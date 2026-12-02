"""PreToolUse hook that keeps each role subagent out of the others' work (ADR-0008).

Claude Code runs it before every tool call, in the parent session and inside
subagents; a subagent's call carries its `agent_type`. A call is denied by
exiting with status 2, the reason on stderr. Python 3.8, standard library only.
"""

import json
import os
import re
import sys
import tempfile

ROLES = ("oracles", "controller", "test-driver")
IMPLEMENTATIONS = ("rust", "java", "ada")
ORACLE_FILES = ("SPEC.md", "TEST.md", "GLOSSARY.md")
ORACLE_FOLDERS = ("scenarios", "docs", "agent-log")
TOOLS = ("Read", "Write", "Edit", "Grep", "Glob", "Bash", "TodoWrite", "ToolSearch")
FENCE = (".claude/agents/", ".claude/hooks/", ".claude/settings")
WRITING_TOOLS = ("Write", "Edit")

ISSUE_ONLY = re.compile(r"\s*(Issue\s+)?#\d+\.?\s*\Z")
SHORT_LABEL = re.compile(r"[\w #-]{0,40}\Z")
ISSUE_VIEW = re.compile(r"gh issue view \d+( --comments)?\Z")
BUILD = re.compile(
    r"(cargo (test|build|clippy)|mvn (verify|test|compile|clean)|alr (build|test|gnatprove|clean)"
    r"|python3? (tracecheck/tracecheck\.py|safetycheck/safetycheck\.py|-m unittest discover safetycheck))"
    r"( [\w./=:,+-]+)*\Z"
)
CD_PREFIX = re.compile(r"cd (rust|java|ada) && ")


def relative(path, cwd, root):
    """The path relative to the repo root, or None if it lies outside it."""
    full = os.path.normpath(os.path.join(cwd, path))
    rel = os.path.relpath(full, root)
    if rel == os.pardir or rel.startswith(os.pardir + os.sep):
        return None
    # Lower case: macOS file names ignore case, so `Rust/` is `rust/`.
    return "" if rel == os.curdir else rel.replace(os.sep, "/").lower()


def owner(rel):
    """Who owns a file of an implementation: 'test-driver', 'controller' or 'shared'.

    None if the path is not in an implementation folder."""
    parts = rel.split("/")
    if parts[0] not in IMPLEMENTATIONS:
        return None
    inside = parts[1:]
    if "tests" in inside or "test" in inside or any("hardware" in part for part in inside):
        return "test-driver"
    if any("controller" in part for part in inside):
        return "controller"
    return "shared"


def other(role):
    return {"controller": "test-driver", "test-driver": "controller"}.get(role)


def read_denial(role, rel):
    if rel is None:
        return "outside the repository"
    if role == "oracles" and owner(rel) is not None:
        return "an oracles session never opens an implementation folder"
    if other(role) and owner(rel) == other(role):
        return "a {} session never opens the {}'s files".format(role, other(role).replace("-", " "))
    return None


def search_denial(role, rel):
    """A search reads every file below its path, so the path must hold none the role may not read."""
    denial = read_denial(role, rel)
    if denial:
        return denial
    parts = rel.split("/")
    in_output = len(parts) > 1 and parts[1] == "target"  # build output and actual logs (TEST.md, 3.1)
    holds_implementation = rel == "" or (parts[0] in IMPLEMENTATIONS and not in_output)
    is_file = "." in parts[-1]
    if holds_implementation and not is_file:
        return "search a folder that holds no implementation, or one file"
    return None


def write_denial(role, rel, exists):
    if rel is None:
        return "outside the repository"
    if rel.startswith("agent-log/"):
        return None
    if role == "oracles":
        if rel in [name.lower() for name in ORACLE_FILES] or rel.split("/")[0] in ORACLE_FOLDERS:
            return None
        return "an oracles session writes only the specification, the scenarios, docs and the agent log"
    file_owner = owner(rel)
    if file_owner in (role, "shared"):
        return None
    if file_owner == other(role) and not exists:
        return None  # creating a new, empty file for the other role is allowed; changing one is not
    return "a {} session writes only its implementation's {} and shared files".format(role, role)


def bash_denial(role, command, cwd, root):
    command = command.strip()
    if ISSUE_VIEW.match(command):
        return None
    if role == "oracles":
        return "an oracles session runs only `gh issue view N`"
    if CD_PREFIX.match(command):
        cwd = os.path.join(root, command.split()[1])
        command = command[CD_PREFIX.match(command).end():]
    for part in command.split(" && "):
        if not BUILD.match(part):
            return "a {} session runs only its implementation's build and test commands".format(role)
        for word in re.split(r"[ =]", part)[1:]:
            if "/" in word:
                denial = search_denial(role, relative(word, cwd, root))
                if denial:
                    return denial
    return None


def decide_role(role, tool, tool_input, cwd, root, exists):
    """The reason to deny a role subagent's tool call, or None to let it run."""
    if tool not in TOOLS:
        return "a {} session uses only {}".format(role, ", ".join(TOOLS))
    if tool == "Bash":
        return bash_denial(role, tool_input.get("command", ""), cwd, root)
    if tool in ("Grep", "Glob"):
        pattern = tool_input.get("pattern", "") if tool == "Glob" else ""
        if ".." in pattern or pattern.startswith("/"):
            return "a search pattern stays below its path"
        rel = relative(tool_input.get("path") or cwd, cwd, root)
        if tool == "Glob" and role != "oracles":
            return read_denial(role, rel)  # names only; any folder of the repo
        return search_denial(role, rel)
    path = tool_input.get("file_path")
    if path is None:
        return None
    full = os.path.normpath(os.path.join(cwd, path))
    rel = relative(path, cwd, root)
    if tool in WRITING_TOOLS:
        reading = read_denial(role, rel) if tool == "Edit" else None
        return reading or write_denial(role, rel, exists(full))
    return read_denial(role, rel)


def decide_parent(tool, tool_input, role_spawned, root):
    """The reason to deny a call outside a role subagent, or None.

    Only role subagents write implementations and scenarios, and a role subagent learns its task
    from the issue alone, so nothing the parent saw can reach it."""
    if tool == "Agent" and tool_input.get("subagent_type") in ROLES:
        if not ISSUE_ONLY.match(tool_input.get("prompt", "")):
            return "brief a role subagent with its issue number only (`Issue #N`); put anything else in the issue"
        if not SHORT_LABEL.match(tool_input.get("description", "")):
            return "a role subagent's description is a short label: letters, digits, spaces, # and -"
    if tool == "SendMessage" and role_spawned:
        return "a role subagent hears from the parent only through its issue"
    if tool in WRITING_TOOLS:
        rel = relative(tool_input.get("file_path", ""), root, root)
        if rel is not None and rel.split("/")[0] in IMPLEMENTATIONS + ("scenarios",):
            return "implementation code and scenarios are written only by role subagents: run the ticket with the run-roles skill"
        if role_spawned and rel is not None and rel.startswith(FENCE):
            return "the fence and the roles' prompts do not change in a session that has run a role"
    return None


def main(raw):
    event = json.loads(raw)
    role = event.get("agent_type")
    tool = event.get("tool_name", "")
    tool_input = event.get("tool_input") or {}
    root = os.path.realpath(os.environ.get("CLAUDE_PROJECT_DIR") or event["cwd"])
    cwd = os.path.realpath(event.get("cwd") or root)
    for key in ("file_path", "path"):
        if isinstance(tool_input.get(key), str):  # a symlink is judged by what it points to
            tool_input[key] = os.path.realpath(os.path.join(cwd, tool_input[key]))
    if role in ROLES:
        return decide_role(role, tool, tool_input, cwd, root, os.path.exists)
    marker = os.path.join(tempfile.gettempdir(), "role-fence-" + str(event.get("session_id")))
    denial = decide_parent(tool, tool_input, os.path.exists(marker), root)
    if denial is None and tool == "Agent" and tool_input.get("subagent_type") in ROLES:
        open(marker, "a").close()
    return denial


if __name__ == "__main__":
    raw = sys.stdin.read()
    try:
        denial = main(raw)
    except Exception as error:
        # Fail closed inside a role subagent; elsewhere a broken fence must not stop every session.
        if any('"agent_type": "{}"'.format(r) in raw.replace('":"', '": "') for r in ROLES):
            denial = "the role fence failed: {!r}".format(error)
        else:
            print("role fence error, call allowed: {!r}".format(error), file=sys.stderr)
            denial = None
    if denial:
        print("Denied by the role fence (ADR-0008): " + denial, file=sys.stderr)
        sys.exit(2)
