"""Finish an agent session: make the branch, origin and its pull request agree.

Run it as a session's last step (AGENTS.md, "Agent log"):

    python3 tools/finishsession/finishsession.py [--base BRANCH] [--title T --body-file F]

With --hook it only checks, for the Stop hook in .claude/settings.json, which
Claude Code and Copilot CLI both run. When commits are being lost (the branch's
PR merged or closed without them), it blocks the end of the turn once, and lets
the next end pass (`stop_hook_active`). Other unsaved work is normal mid-task:
it only warns (`systemMessage`, which Copilot CLI does not show).

It fetches origin, refuses `main` and uncommitted or untracked files, finds the
branch's pull request, merges the PR's base into the branch when the base has
moved, pushes, opens the PR when there is none (assigned to the `gh` user, the
other members as reviewers), and checks again after the push that the PR is
still open and points at the pushed commit. When a branch with no PR targets
`main` and only changes entries under `agent-log/` (excluding
`agent-log/README.md`), it opens the PR without reviewers and turns on
auto-merge, so the PR merges itself once CI is green. It never assumes: every
check reads git or GitHub.

Exit 0: the branch is pushed and its PR is open at HEAD, or a new log-only PR
has auto-merge on, or all of it is already on the base. Exit 1: something needs a person or the agent; the message says
what. Exit 2: bad arguments, or git or gh failed.
"""

import argparse
import json
import subprocess
import sys
import time

TRUNK = "main"
AGENT_LOG_DIR = "agent-log/"
AGENT_LOG_README = "agent-log/README.md"
MEMBERS = ("Alef-Keuffer", "diogo-febra-ferreira", "artmear")
PR_FIELDS = "number,state,baseRefName,headRefOid,url"


class Stop(Exception):
    """Something needs a person or the agent (exit 1)."""


class ToolError(Exception):
    """git or gh failed (exit 2)."""


def run(*args, check=True):
    done = subprocess.run(args, capture_output=True, text=True)
    if check and done.returncode != 0:
        raise ToolError("{} failed: {}".format(" ".join(args), done.stderr.strip()))
    return done


def out(*args):
    return run(*args).stdout.strip()


def choose_pr(prs):
    """The branch's open PR if any, else its most recent one, else None."""
    open_prs = [pr for pr in prs if pr["state"] == "OPEN"]
    if open_prs:
        return open_prs[0]
    return max(prs, key=lambda pr: pr["number"]) if prs else None


def check_finished_pr(pr, head_in_base, branch):
    """For a merged or closed PR: True if HEAD is already on the base, else Stop."""
    if head_in_base:
        return True
    if pr["state"] == "MERGED":
        raise Stop(
            "PR #{n} is already merged, and HEAD has commits it does not. Start a new "
            "branch from origin/{base}, cherry-pick `git log origin/{base}..{branch}`, "
            "and run this again there.".format(n=pr["number"], base=pr["baseRefName"], branch=branch)
        )
    raise Stop(
        "PR #{n} was closed without merging. Ask whether to reopen it or open a new one.".format(
            n=pr["number"]
        )
    )


def check_after_push(pr, head):
    """After the push, the PR must still be open and point at HEAD."""
    if pr["state"] != "OPEN":
        raise Stop(
            "PR #{n} is {state} now, and the push may have missed it. Run this again "
            "to see what is left.".format(n=pr["number"], state=pr["state"].lower())
        )
    if pr["headRefOid"] != head:
        raise Stop(
            "PR #{n} points at {got}, not at HEAD {head}.".format(
                n=pr["number"], got=pr["headRefOid"][:7], head=head[:7]
            )
        )


def reviewers(me):
    return [member for member in MEMBERS if member.lower() != me.lower()]


def is_agent_log_only(paths):
    """True if every changed path is an entry under agent-log/ (not README.md)."""
    return bool(paths) and all(
        path.startswith(AGENT_LOG_DIR) and path != AGENT_LOG_README
        for path in paths
    )


def changed_files(base):
    """Paths that differ between origin/<base> and HEAD."""
    raw = run("git", "diff", "--name-only", "-z", "origin/" + base, "HEAD").stdout
    return [path for path in raw.split("\0") if path]


def open_log_pr(branch, args):
    """Open the PR of an agent-log-only branch and let it merge itself (docs/grilling/2026-12-16-parallel-tickets.md, Q22)."""
    body = ["--body-file", args.body_file] if args.body_file else [
        "--body", "Agent-log entries only. It merges itself once CI is green (AGENTS.md, \"Agent log\")."]
    url = out("gh", "pr", "create", "--base", TRUNK, "--head", branch,
              "--title", args.title or "agent-log: " + branch, *body, "--assignee", "@me")
    merging = run("gh", "pr", "merge", url, "--auto", "--merge", check=False)
    if merging.returncode != 0:
        raise Stop("Opened {} but could not turn on auto-merge: {}. Run `gh pr merge --auto "
                   "--merge {}`.".format(url, merging.stderr.strip(), url))
    print("finishsession: agent-log-only session; {} merges itself once CI is green.".format(url))


def prs_for(branch):
    listed = out("gh", "pr", "list", "--head", branch, "--state", "all", "--json", PR_FIELDS)
    return json.loads(listed)


def is_ancestor(commit, of):
    return run("git", "merge-base", "--is-ancestor", commit, of, check=False).returncode == 0


def in_base(base):
    """True if HEAD's changes are all on origin/<base>, even after a squash or rebase merge."""
    if is_ancestor("HEAD", "origin/" + base):
        return True
    merged = run("git", "merge-tree", "--write-tree", "origin/" + base, "HEAD", check=False)
    return merged.returncode == 0 and merged.stdout.split()[0] == out("git", "rev-parse", "origin/" + base + "^{tree}")


def ensure_base_merged(base):
    if is_ancestor("origin/" + base, "HEAD"):
        return
    if base != TRUNK:
        raise Stop("origin/{} has moved. The branch is on a stack: update it with `gh stack` "
                   "(docs/agents/stacked-prs.md), not a merge, and run this again.".format(base))
    if run("git", "merge", "--no-edit", "origin/" + base, check=False).returncode != 0:
        run("git", "merge", "--abort", check=False)
        raise Stop("origin/{} does not merge cleanly. Resolve the merge, commit, and run this again.".format(base))
    print("finishsession: merged origin/{} into the branch".format(base))


def unsaved():
    """What a session would leave behind now (read-only): (lost, pending), lists of sentences.

    lost: commits that no PR will carry. pending: work not saved yet, normal mid-task.
    """
    issues, lost = [], []
    branch = out("git", "branch", "--show-current")
    dirty = run("git", "status", "--porcelain").stdout.rstrip()
    if dirty:
        issues.append("Uncommitted or untracked files:\n" + dirty)
    if not branch or branch == TRUNK:
        return [], []  # the main checkout holds work that is not a session's
    run("git", "fetch", "origin", "--prune")
    pr = choose_pr(prs_for(branch))
    base = pr["baseRefName"] if pr else TRUNK
    if in_base(base):
        return lost, issues
    if not is_ancestor("HEAD", "origin/" + branch):
        issues.append("{} has commits not on origin.".format(branch))
    if pr is None:
        issues.append("{} has no pull request.".format(branch))
    elif pr["state"] != "OPEN":
        try:
            check_finished_pr(pr, False, branch)
        except Stop as stop:
            lost.append(str(stop))
    elif pr["headRefOid"] != out("git", "rev-parse", "HEAD"):
        issues.append("PR #{} is not at HEAD.".format(pr["number"]))
    return lost, issues


def hook_reply(stdin_text, lost, pending):
    """The Stop hook's stdout: block once when commits are lost, warn on other unsaved work."""
    try:
        already = json.loads(stdin_text or "{}").get("stop_hook_active", False)
    except ValueError:
        already = False
    if lost and not already:
        reason = (
            "Commits from this session are on no pull request:\n- " + "\n- ".join(lost + pending)
            + "\nDo what it says, or tell the user and end the turn."
        )
        return json.dumps({"decision": "block", "reason": reason})
    if not (lost or pending):
        return ""
    message = (
        "finishsession: work not saved yet:\n- " + "\n- ".join(lost + pending)
        + "\nWhen the session is done, commit and run `python3 tools/finishsession/finishsession.py` "
        "(AGENTS.md, \"Agent log\")."
    )
    return json.dumps({"systemMessage": message})


def finish(args):
    run("git", "fetch", "origin", "--prune")
    branch = out("git", "branch", "--show-current")
    if not branch:
        raise Stop("HEAD is detached. Check out the session's branch.")
    if branch == TRUNK:
        raise Stop("On {}. Commit the session's work on its own branch.".format(TRUNK))
    dirty = run("git", "status", "--porcelain").stdout.rstrip()
    if dirty:
        raise Stop("Uncommitted or untracked files. Commit them (or ignore them) first:\n" + dirty)

    pr = choose_pr(prs_for(branch))
    if pr is not None and pr["state"] != "OPEN":
        base = pr["baseRefName"]
        if check_finished_pr(pr, in_base(base), branch):
            print("finishsession: PR #{} is {} and HEAD is already on origin/{}. Nothing to do.".format(
                pr["number"], pr["state"].lower(), base))
            return
    base = pr["baseRefName"] if pr else (args.base or TRUNK)
    if args.base and pr and args.base != base:
        raise Stop("PR #{} targets {}, not {}.".format(pr["number"], base, args.base))
    if pr is None and in_base(base):
        print("finishsession: HEAD is already on origin/{}. Nothing to do.".format(base))
        return

    ensure_base_merged(base)
    run("git", "push", "-u", "origin", branch)
    head = out("git", "rev-parse", "HEAD")
    if out("git", "rev-parse", "origin/" + branch) != head:
        raise Stop("origin/{} is not at HEAD after the push.".format(branch))
    if pr is None and base == TRUNK and is_agent_log_only(changed_files(TRUNK)):
        open_log_pr(branch, args)
        return

    if pr is None:
        if not (args.title and args.body_file):
            raise Stop(
                "{} has no PR. Run this again with --title and --body-file to open one "
                "(on a stack, run `gh stack submit --auto` first instead).".format(branch)
            )
        me = out("gh", "api", "user", "--jq", ".login")
        run("gh", "pr", "create", "--base", base, "--head", branch, "--title", args.title,
            "--body-file", args.body_file, "--assignee", "@me",
            "--reviewer", ",".join(reviewers(me)))

    # GitHub can take a few seconds to see the push.
    for _ in range(10):
        pr = choose_pr(prs_for(branch))
        if pr is not None and (pr["state"] != "OPEN" or pr["headRefOid"] == head):
            break
        time.sleep(1)
    if pr is None:
        raise Stop("No PR found for {} after opening it.".format(branch))
    check_after_push(pr, head)
    print("finishsession: PR #{} is open at {} on {}, based on {}. {}".format(
        pr["number"], head[:7], branch, base, pr["url"]))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--base", help="the PR's base when it opens one (default: main)")
    parser.add_argument("--title", help="title of the PR to open, when the branch has none")
    parser.add_argument("--body-file", help="body of the PR to open, when the branch has none")
    parser.add_argument("--hook", action="store_true", help="Stop hook mode (see above)")
    args = parser.parse_args(argv)
    if args.hook:
        try:
            reply = hook_reply(sys.stdin.read(), *unsaved())
        except (ToolError, OSError) as error:
            # A hook must never break the agent's turn: report and let it end.
            print("finishsession --hook: " + str(error), file=sys.stderr)
            return 0
        if reply:
            print(reply)
        return 0
    try:
        finish(args)
    except Stop as stop:
        print("finishsession: " + str(stop), file=sys.stderr)
        return 1
    except ToolError as error:
        print("finishsession: " + str(error), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
