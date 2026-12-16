"""List the tickets that can start now, and the waves the rest follow in.

    python3 tools/nextwave/nextwave.py [SELECTION ...] [--label TEXT] [--title TEXT]
                                 [--provider claude|codex] [--template TEXT]
    python3 tools/nextwave/nextwave.py --apply CHILD:BLOCKER ...
    python3 tools/nextwave/nextwave.py --lint

Decisions in docs/grilling/2026-12-16-wave-launcher.md (Q1, Q2, Q3b, Q3c, Q4,
Q5, Q5b, Q6, Q9, Q10, Q11, Q12, Q14, Q16, Q18). It reads GitHub through `gh`, fetches
origin/main, and launches nothing.

A ticket is ready when it is open, labelled `ready-for-agent`, has no open
blocker, has no sub-issues, and is not in flight: no open PR lists it in
`closingIssuesReferences`, and it has no `in-progress` label.

A selection is issue numbers, comma lists and ranges, mixed (`301-303,308`);
`--label` and `--title` keep the tickets with a label or a title containing the
text. With no selection every ready ticket is listed. A selected ticket that is
not ready is reported with its reason; a blocked one still goes in a later wave.

A wave 1 ticket whose predicted writes overlap an open PR is held, and a ready
ticket whose prediction is stale is marked so; README.md has the rules and the
`Writes:` format.

Wave 1 is the ready tickets; wave N+1 is the tickets blocked only by earlier
waves. Only wave 1 can be launched, so only its tickets get a prompt. A ticket
blocked by one outside the plan is in no wave.

`--apply 365:364,368:367` lists and launches nothing: it adds each accepted
blocker link (#365 blocked by #364) through GitHub's `blocked_by` dependencies
API, and leaves a link that is already there alone (wave launcher, Q12).

`--lint` lists and launches nothing: it reports every pair of open
`ready-for-agent` tickets whose `Writes:` overlap with no chain of blocker links
between them (Q3c), and, for each merged PR, the files it changed outside its tickets'
`Writes:` (Q14). `agent-log/` counts in neither. It changes nothing.

Exit 0: listed, linted, or links applied. Exit 2: bad arguments, or gh or git failed.
"""

import argparse
import fnmatch
import json
import re
import string
import subprocess
import sys

READY_LABEL = "ready-for-agent"
IN_PROGRESS_LABEL = "in-progress"
NO_ROLE = "shared tooling (no bridge role)"
ROLE = re.compile(r"Role: \*\*(.+?)\*\*\.")
DEFAULT_TEMPLATE = "{skill}implement #{n} as {role}, then {skill}pr"
PLACEHOLDERS = {"n", "role", "skill", "title"}
SKILL_PREFIX = {"claude": "/", "codex": "$"}
WAVE_WARNING = 8
IGNORED = "agent-log/"
PREDICTION = re.compile(
    r"^Predicted by /plan-waves at ([0-9a-f]{7,40}) on (\d{4}-\d{2}-\d{2})[ \t\r]*\n"
    r"(?:[ \t\r]*\n)*Writes: (.+?)[ \t\r]*$",
    re.M,
)
ISSUES_QUERY = """
query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    issues(states: OPEN, first: 100, after: $endCursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number title body
        labels(first: 50) { nodes { name } }
        subIssuesSummary { total }
        blockedBy(first: 50) { nodes { number state closedAt } }
      }
    }
  }
}
"""
MERGED_QUERY = """
query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: MERGED, first: 50, after: $endCursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        files(first: 100) { totalCount nodes { path } }
        closingIssuesReferences(first: 10) { nodes { number body } }
      }
    }
  }
}
"""


class ToolError(Exception):
    """gh failed (exit 2)."""


def run_tool(*command):
    done = subprocess.run(command, capture_output=True, text=True)
    if done.returncode != 0:
        raise ToolError("{} {} failed: {}".format(command[0], command[1], done.stderr.strip()))
    return done.stdout


def gh(*args):
    return run_tool("gh", *args)


def git(*args):
    return run_tool("git", *args)


def changed_since(sha):
    """Files changed on origin/main since sha, or None when git does not know sha."""
    try:
        return git("diff", "--name-only", sha, "origin/main").split()
    except ToolError:
        return None


def fetch():
    """The open issues, the open PRs, and the files each open PR changed; fetches origin/main."""
    issues = graphql_nodes(ISSUES_QUERY, "issues")
    prs = json.loads(
        gh("pr", "list", "--state", "open", "--limit", "1000", "--json", "number,closingIssuesReferences")
    )
    pr_files = {pr["number"]: gh("pr", "diff", str(pr["number"]), "--name-only").split() for pr in prs}
    git("fetch", "--quiet", "origin", "main")
    return issues, prs, pr_files


def graphql_nodes(query, connection):
    out = gh(
        "api", "graphql", "--paginate",
        "-F", "owner={owner}", "-F", "name={repo}",
        "-f", "query=" + query,
        "--jq", ".data.repository.{}.nodes[]".format(connection),
    )
    return [json.loads(line) for line in out.splitlines() if line.strip()]


def tracked_on_main():
    """The files on origin/main, after fetching it."""
    git("fetch", "--quiet", "origin", "main")
    return git("ls-tree", "-r", "--name-only", "origin/main").split()


def prediction(body):
    """(sha, date, writes) from a ticket body's last `Writes:` line, or None."""
    found = PREDICTION.findall(body)
    if not found:
        return None
    sha, date, line = found[-1]
    writes = [p.strip().strip("`") for p in line.split(",")]
    return sha, date, [p for p in writes if p]


def written(path, writes):
    """Whether path is one of writes: a folder ending in `/`, or a path or glob."""
    return any(path.startswith(p) if p.endswith("/") else fnmatch.fnmatchcase(path, p) for p in writes)


def without_agent_log(files):
    return sorted(f for f in files if not f.startswith(IGNORED))


def conflict(issue, pr_files):
    """Why a ticket's writes would conflict with an open PR, or None."""
    predicted = prediction(issue["body"] or "")
    if predicted is None:
        return None
    _, _, writes = predicted
    for pr in sorted(pr_files):
        overlap = [f for f in without_agent_log(pr_files[pr]) if written(f, writes)]
        if overlap:
            return "would conflict with PR #{} on {}".format(pr, overlap[0])
    return None


def staleness(issue):
    """The listing's stale mark for a ticket, or None when its prediction is fresh."""
    predicted = prediction(issue["body"] or "")
    if predicted is None:
        return "stale: no prediction"
    sha, date, writes = predicted
    files = changed_since(sha)
    blocker_closed = any(
        b["state"] == "CLOSED" and (b.get("closedAt") or "")[:10] >= date for b in issue["blockedBy"]["nodes"]
    )
    if files is None or blocker_closed or any(written(f, writes) for f in without_agent_log(files)):
        return "stale since " + sha
    return None


def writes_of(issue):
    """A ticket's predicted writes without `agent-log/`, or None when it has no prediction."""
    predicted = prediction(issue["body"] or "")
    return None if predicted is None else [w for w in predicted[2] if not w.startswith(IGNORED)]


def shared_write(a, b, tracked):
    """An entry of one writes list that the other covers, else a tracked file both cover, or None."""
    return (
        next((w for w in a if written(w, b)), None)
        or next((w for w in b if written(w, a)), None)
        or next((f for f in tracked if written(f, a) and written(f, b)), None)
    )


def ordered_after(number, blockers):
    """Every ticket that number waits for, through any chain of open tickets' open blockers."""
    seen, todo = set(), [number]
    while todo:
        for blocker in blockers.get(todo.pop(), ()):
            if blocker not in seen:
                seen.add(blocker)
                todo.append(blocker)
    return seen


def missing_links(issues, tracked):
    """Lines for every pair of ready tickets whose writes overlap with no chain of blocker links
    between them (Q3c). Writes overlap when one covers an entry of the other, or both cover a file
    of tracked."""
    writes = {i["number"]: writes_of(i) for i in issues if READY_LABEL in labels(i)}
    writes = {n: w for n, w in writes.items() if w}
    blockers = {i["number"]: open_blockers(i) for i in issues}
    after = {n: ordered_after(n, blockers) for n in writes}
    lines = []
    for a in sorted(writes):
        for b in sorted(n for n in writes if n > a):
            linked = a in after[b] or b in after[a]
            shared = shared_write(writes[a], writes[b], tracked)
            if shared and not linked:
                lines.append("#{} and #{} both write {}".format(a, b, shared))
    return lines


def prediction_misses(merged):
    """Lines for each merged PR with the files it changed outside its tickets' writes (Q14)."""
    lines = []
    for pr in sorted(merged, key=lambda p: p["number"]):
        tickets = [t for t in pr["closingIssuesReferences"]["nodes"] if writes_of(t) is not None]
        writes = [w for t in tickets for w in writes_of(t)]
        if not tickets:
            continue
        files = [f["path"] for f in pr["files"]["nodes"]]
        if pr["files"]["totalCount"] > len(files):
            files = gh("pr", "diff", str(pr["number"]), "--name-only").split()
        outside = [f for f in without_agent_log(files) if not written(f, writes)]
        if outside:
            refs = ", ".join("#{}".format(t["number"]) for t in tickets)
            lines.append("PR #{} ({}): {}".format(pr["number"], refs, ", ".join(outside)))
    return lines


def parse_selection(items):
    """Issue numbers from `301-303,308`-style items; ValueError when malformed."""
    numbers = set()
    for item in items:
        for part in item.split(","):
            low, dash, high = part.strip().partition("-")
            if not low.isdigit() or (dash and not (high.isdigit() and int(low) <= int(high))):
                raise ValueError("bad selection {!r}: use numbers and ranges, as in 301-303,308".format(part))
            numbers.update(range(int(low), int(high or low) + 1))
    return numbers


def check_template(template):
    """ValueError when the template names a placeholder other than PLACEHOLDERS."""
    try:
        fields = {field for _, field, _, _ in string.Formatter().parse(template) if field is not None}
    except ValueError as error:
        raise ValueError("bad template: {}".format(error)) from None
    unknown = sorted(fields - PLACEHOLDERS)
    if unknown:
        raise ValueError(
            "unknown placeholder {} in the template; use {}".format(
                ", ".join("{" + f + "}" for f in unknown), ", ".join("{" + p + "}" for p in sorted(PLACEHOLDERS))
            )
        )


def parse_links(items):
    """(child, blocker) pairs from `365:364,368:367`-style items; ValueError when malformed."""
    links = []
    for item in items:
        for part in item.split(","):
            child, colon, blocker = part.strip().partition(":")
            if not (colon and child.isdigit() and blocker.isdigit() and child != blocker):
                raise ValueError("bad link {!r}: use CHILD:BLOCKER, as in 365:364".format(part))
            links.append((int(child), int(blocker)))
    return links


def apply_links(links):
    """Add each blocker link that is not there yet, yielding one line per link as it is done."""
    for child, blocker in links:
        path = "repos/{{owner}}/{{repo}}/issues/{}/dependencies/blocked_by".format(child)
        line = "#{} blocked by #{}: ".format(child, blocker)
        if str(blocker) in gh("api", path, "--paginate", "--jq", ".[].number").split():
            yield line + "already there"
            continue
        blocker_id = gh("api", "repos/{{owner}}/{{repo}}/issues/{}".format(blocker), "--jq", ".id").strip()
        gh("api", path, "--method", "POST", "-F", "issue_id=" + blocker_id)
        yield line + "added"


def labels(issue):
    return [label["name"] for label in issue["labels"]["nodes"]]


def open_blockers(issue):
    return sorted(b["number"] for b in issue["blockedBy"]["nodes"] if b["state"] == "OPEN")


def role(issue):
    match = ROLE.search(issue["body"] or "")
    return match.group(1) if match else NO_ROLE


def not_planned(issue, closing):
    """Why an open ticket is out of every wave, or None if it can be planned."""
    if READY_LABEL not in labels(issue):
        return "not labelled " + READY_LABEL
    if issue["subIssuesSummary"]["total"]:
        return "has sub-issues"
    if IN_PROGRESS_LABEL in labels(issue):
        return "in flight (label {})".format(IN_PROGRESS_LABEL)
    if issue["number"] in closing:
        return "in flight (PR #{})".format(closing[issue["number"]])
    return None


def waves(candidates):
    """Wave 1 the unblocked candidates, wave N+1 those blocked only by earlier waves."""
    placed, plan = set(), []
    left = sorted(candidates)
    while True:
        wave = [n for n in left if set(open_blockers(candidates[n])) <= placed]
        if not wave:
            return plan, left
        plan.append(wave)
        placed.update(wave)
        left = [n for n in left if n not in placed]


def on_cycle(number, candidates):
    seen, todo = set(), list(open_blockers(candidates[number]))
    while todo:
        blocker = todo.pop()
        if blocker == number:
            return True
        if blocker in candidates and blocker not in seen:
            seen.add(blocker)
            todo += open_blockers(candidates[blocker])
    return False


def report(issues,prs, pr_files, selected, label, title, template, skill):
    closing = {ref["number"]: pr["number"] for pr in prs for ref in pr["closingIssuesReferences"]}
    by_number = {issue["number"]: issue for issue in issues}
    lines, skipped = [], []

    def chosen(issue):
        return (
            (selected is None or issue["number"] in selected)
            and (label is None or any(label.lower() in name.lower() for name in labels(issue)))
            and (title is None or title.lower() in issue["title"].lower())
        )

    candidates = {}
    for number in sorted(by_number):
        issue = by_number[number]
        if not chosen(issue):
            continue
        reason = not_planned(issue, closing)
        if reason:
            skipped.append((number, reason))
        else:
            candidates[number] = issue
    if selected is not None:
        skipped += [(n, "closed, or not an issue") for n in selected if n not in by_number]

    plan, unplaced = waves(candidates)
    wave_one = plan[0] if plan else []
    conflicts = [(n, conflict(candidates[n], pr_files)) for n in wave_one]
    first = [n for n, reason in conflicts if reason is None]
    held = [(n, reason) for n, reason in conflicts if reason]

    lines.append("Ready:")
    for number in first:
        issue = candidates[number]
        mark = staleness(issue)
        lines.append("#{} {}".format(number, issue["title"]) + (" ({})".format(mark) if mark else ""))
        prompt = template.format(n=number, role=role(issue), skill=skill, title=issue["title"])
        lines.append("  prompt: " + prompt)
    if not first:
        lines.append("(none)")

    if held:
        lines.append("Held:")
        lines += ["#{} {}".format(n, reason) for n, reason in held]

    if selected is not None:
        skipped += [(n, "blocked by " + ", ".join("#{}".format(b) for b in open_blockers(candidates[n])))
                    for n in candidates if n not in wave_one]
        if skipped:
            lines.append("Skipped:")
            lines += ["#{} {}".format(n, reason) for n, reason in sorted(skipped)]

    lines.append(" · ".join("Wave {}: {}".format(i, ", ".join(map(str, w))) for i, w in enumerate(plan, 1)) or "No wave.")
    for number in unplaced:
        blockers = open_blockers(candidates[number])
        outside = [b for b in blockers if b not in candidates]
        if outside:
            reason = "{}, outside the plan".format(", ".join("#{}".format(b) for b in outside))
        elif on_cycle(number, candidates):
            reason = "a cycle"
        else:
            reason = "{}, in no wave".format(", ".join("#{}".format(b) for b in blockers))
        lines.append("#{} is in no wave: blocked by {}".format(number, reason))
    warnings = [
        "warning: wave {} has {} tickets, more than {}".format(i, len(w), WAVE_WARNING)
        for i, w in enumerate(plan, 1)
        if len(w) > WAVE_WARNING
    ]
    return lines, warnings


def parser():
    p = argparse.ArgumentParser(description="List the tickets that can start now, and their waves.")
    p.add_argument("selection", nargs="*", help="issue numbers, comma lists and ranges, as in 301-303,308")
    p.add_argument("--label", help="keep tickets with a label containing this text")
    p.add_argument("--title", help="keep tickets whose title contains this text")
    p.add_argument("--provider", choices=sorted(SKILL_PREFIX), default="claude")
    p.add_argument("--template", default=DEFAULT_TEMPLATE, help="prompt with {n}, {role}, {skill} and {title}")
    p.add_argument("--lint", action="store_true", help="report missing blocker links and prediction misses")
    p.add_argument("--apply", nargs="+", metavar="CHILD:BLOCKER", help="add these accepted blocker links, as in 365:364")
    return p


def main(argv=None):
    args = parser().parse_args(argv)
    if args.apply is not None:
        return main_apply(args)
    if args.lint:
        return main_lint(args)
    try:
        selected = parse_selection(args.selection) if args.selection else None
        check_template(args.template)
        issues, prs, pr_files = fetch()
    except (ValueError, ToolError) as error:
        print("nextwave: {}".format(error), file=sys.stderr)
        return 2
    lines, warnings = report(
        issues, prs, pr_files, selected, args.label, args.title, args.template, SKILL_PREFIX[args.provider]
    )
    print("\n".join(lines))
    for warning in warnings:
        print(warning, file=sys.stderr)
    return 0


def main_lint(args):
    try:
        if args.selection or args.label or args.title:
            raise ValueError("--lint takes no selection, --label or --title")
        sections = [
            ("Missing links:", missing_links(graphql_nodes(ISSUES_QUERY, "issues"), tracked_on_main())),
            ("Prediction misses:", prediction_misses(graphql_nodes(MERGED_QUERY, "pullRequests"))),
        ]
    except (ValueError, ToolError) as error:
        print("nextwave: {}".format(error), file=sys.stderr)
        return 2
    for heading, lines in sections:
        print("\n".join([heading] + (lines or ["(none)"])))
    return 0


def main_apply(args):
    try:
        if args.selection or args.label or args.title:
            raise ValueError("--apply takes links only, no selection, --label or --title")
        for line in apply_links(parse_links(args.apply)):
            print(line, flush=True)
    except (ValueError, ToolError) as error:
        print("nextwave: {}".format(error), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
