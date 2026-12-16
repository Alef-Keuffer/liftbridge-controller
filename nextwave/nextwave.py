"""List the tickets that can start now, and the waves the rest follow in.

    python3 nextwave/nextwave.py [SELECTION ...] [--label TEXT] [--title TEXT]
                                 [--provider claude|codex] [--template TEXT]

Decisions in docs/grilling/2026-12-16-wave-launcher.md (Q1, Q2, Q3b, Q4, Q5,
Q5b, Q6, Q9, Q10, Q11, Q16, Q18). It reads GitHub through `gh`, fetches
origin/main, and launches nothing.

A ticket is ready when it is open, labelled `ready-for-agent`, has no open
blocker, has no sub-issues, and is not in flight: no open PR lists it in
`closingIssuesReferences`, and it has no `in-progress` label.

A selection is issue numbers, comma lists and ranges, mixed (`301-303,308`);
`--label` and `--title` keep the tickets with a label or a title containing the
text. With no selection every ready ticket is listed. A selected ticket that is
not ready is reported with its reason; a blocked one still goes in a later wave.

A ticket's predicted writes are its `Writes:` line (README.md). A wave 1
ticket whose writes overlap the files an open PR changed is held, not listed as
ready. A listed ticket is marked stale when it has no prediction, a predicted
file changed on origin/main since the prediction's SHA, or a blocker closed on
or after its date. `agent-log/` never counts.

Wave 1 is the ready tickets; wave N+1 is the tickets blocked only by earlier
waves. Only wave 1 can be launched, so only its tickets get a prompt. A ticket
blocked by one outside the plan is in no wave.

Exit 0: listed. Exit 2: bad arguments, or gh failed.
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
    """The open issues, the open PRs, and the files each open PR changed."""
    issues = gh(
        "api", "graphql", "--paginate",
        "-F", "owner={owner}", "-F", "name={repo}",
        "-f", "query=" + ISSUES_QUERY,
        "--jq", ".data.repository.issues.nodes[]",
    )
    prs = json.loads(
        gh("pr", "list", "--state", "open", "--limit", "1000", "--json", "number,closingIssuesReferences")
    )
    pr_files = {pr["number"]: gh("pr", "diff", str(pr["number"]), "--name-only").split() for pr in prs}
    git("fetch", "--quiet", "origin", "main")
    return [json.loads(line) for line in issues.splitlines() if line.strip()], prs, pr_files


def prediction(body):
    """(sha, date, writes) from a ticket body's `Writes:` line, or None."""
    match = PREDICTION.search(body)
    if not match:
        return None
    writes = [p.strip().strip("`") for p in match.group(3).split(",")]
    return match.group(1), match.group(2), [p for p in writes if p]


def written(path, writes):
    """Whether path is one of writes: a folder ending in `/`, or a path or glob."""
    return any(path.startswith(p) if p.endswith("/") else fnmatch.fnmatchcase(path, p) for p in writes)


def counted(files):
    return sorted(f for f in files if not f.startswith(IGNORED))


def conflict(issue, pr_files):
    """Why a ticket's writes would conflict with an open PR, or None."""
    predicted = prediction(issue["body"] or "")
    if predicted is None:
        return None
    for pr in sorted(pr_files):
        overlap = [f for f in counted(pr_files[pr]) if written(f, predicted[2])]
        if overlap:
            return "would conflict with PR #{} on {}".format(pr, overlap[0])
    return None


def staleness(issue, changed):
    """The listing's stale mark for a ticket, or None when its prediction is fresh."""
    predicted = prediction(issue["body"] or "")
    if predicted is None:
        return "stale: no prediction"
    sha, date, writes = predicted
    files = changed(sha)
    blocker_closed = any(
        b["state"] == "CLOSED" and (b.get("closedAt") or "")[:10] >= date for b in issue["blockedBy"]["nodes"]
    )
    if files is None or blocker_closed or any(written(f, writes) for f in counted(files)):
        return "stale since " + sha
    return None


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


def report(issues, prs, pr_files, changed, selected, label, title, template, skill):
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
    held = [(n, conflict(candidates[n], pr_files)) for n in wave_one]
    first = [n for n, reason in held if reason is None]
    held = [(n, reason) for n, reason in held if reason]

    lines.append("Ready:")
    for number in first:
        issue = candidates[number]
        mark = staleness(issue, changed)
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
        outside = [b for b in open_blockers(candidates[number]) if b not in candidates]
        lines.append(
            "#{} is in no wave: blocked by {}".format(
                number, ", ".join("#{}".format(b) for b in outside) or "a cycle"
            )
            + (", outside the plan" if outside else "")
        )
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
    return p


def main(argv=None):
    args = parser().parse_args(argv)
    try:
        selected = parse_selection(args.selection) if args.selection else None
        check_template(args.template)
        issues, prs, pr_files = fetch()
    except (ValueError, ToolError) as error:
        print("nextwave: {}".format(error), file=sys.stderr)
        return 2
    lines, warnings = report(
        issues, prs, pr_files, changed_since, selected, args.label, args.title, args.template, SKILL_PREFIX[args.provider]
    )
    print("\n".join(lines))
    for warning in warnings:
        print(warning, file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
