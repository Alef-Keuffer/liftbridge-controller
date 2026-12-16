"""Tests for nextwave on `gh` output recorded on 2026-12-16 (testdata/, no network)."""

import json
import re
import unittest
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
from unittest import mock

import nextwave

TESTDATA = Path(__file__).parent / "testdata"
ISSUES = [json.loads(line) for line in (TESTDATA / "issues.jsonl").read_text(encoding="utf-8").splitlines()]
PRS = json.loads((TESTDATA / "prs.json").read_text(encoding="utf-8"))
CLOSING_PR = json.loads((TESTDATA / "pr-closing.json").read_text(encoding="utf-8"))


def issue(number, issues):
    return next(i for i in issues if i["number"] == number)


def copy_issues():
    return json.loads(json.dumps(ISSUES))


SHA = "1a2b3c4"
TITLE_370 = "#370 nextwave.py: list ready tickets and their waves"


def predicted(number, writes, sha=SHA, date="2026-12-16"):
    issues = copy_issues()
    issue(number, issues)["body"] += "\n\nPredicted by /plan-waves at {} on {}\r\nWrites: {}\r\n".format(sha, date, writes)
    return issues


def run(*argv, issues=ISSUES, prs=PRS, pr_files=None, main_changes=()):
    """Run main on recorded gh output, with open PRs changing pr_files ({pr: [file]}) and
    origin/main changed since SHA; return (exit code, stdout, stderr)."""
    pr_files = pr_files or {}
    prs = prs + [{"number": n, "closingIssuesReferences": []} for n in pr_files]

    def gh(*args):
        if args[:2] == ("api", "graphql"):
            return "".join(json.dumps(i) + "\n" for i in issues)
        if args[:2] == ("pr", "list"):
            return json.dumps(prs)
        if args[:2] == ("pr", "diff") and args[3:] == ("--name-only",):
            return "".join(f + "\n" for f in pr_files.get(int(args[2]), []))
        raise AssertionError("unexpected gh call: {}".format(args))

    def git(*args):
        if args[0] == "fetch":
            return ""
        if args[:2] == ("diff", "--name-only") and args[2] != SHA:
            raise nextwave.ToolError("git diff failed: bad revision")
        if args == ("diff", "--name-only", SHA, "origin/main"):
            return "".join(f + "\n" for f in main_changes)
        raise AssertionError("unexpected git call: {}".format(args))

    out, err = StringIO(), StringIO()
    with mock.patch.object(nextwave, "gh", gh), mock.patch.object(nextwave, "git", git), \
            redirect_stdout(out), redirect_stderr(err):
        code = nextwave.main(list(argv))
    return code, out.getvalue(), err.getvalue()



WAVES = (
    "Wave 1: 201, 203, 217, 349, 362, 364, 366, 370"
    " · Wave 2: 202, 363, 367, 371"
    " · Wave 3: 204, 304, 305, 307, 365, 368, 372"
    " · Wave 4: 309, 310, 311, 312, 313, 373, 374"
    " · Wave 5: 314, 315, 316, 317"
    " · Wave 6: 318"
    " · Wave 7: 319, 320"
    " · Wave 8: 322"
    " · Wave 9: 321, 323"
    " · Wave 10: 324"
)


class NoSelection(unittest.TestCase):
    def test_lists_every_ready_ticket_then_the_waves(self):
        code, out, err = run()
        self.assertEqual(code, 0)
        self.assertEqual(err, "")
        lines = out.splitlines()
        self.assertEqual(lines[0], "Ready:")
        ready = [line.split()[0] for line in lines if line.startswith("#")]
        self.assertEqual(ready, ["#201", "#203", "#217", "#349", "#362", "#364", "#366", "#370"])
        self.assertIn(WAVES, lines)
        self.assertLess(lines.index(TITLE_370 + " (stale: no prediction)"), lines.index(WAVES))
        self.assertNotIn("Skipped:", out)


class Selection(unittest.TestCase):
    def test_numbers_ranges_and_skip_reasons(self):
        code, out, _ = run("201-204,370", "135", "361", "999")
        self.assertEqual(code, 0)
        self.assertEqual(
            out.splitlines(),
            [
                "Ready:",
                "#201 Ada/SPARK: gold contracts for Run_Context (ADR-0014) (stale: no prediction)",
                "  prompt: /implement #201 as test driver, then /pr",
                "#203 Ada/SPARK: gold contracts for Bridge_Main speed parsing (ADR-0014) (stale: no prediction)",
                "  prompt: /implement #203 as test driver, then /pr",
                "#370 nextwave.py: list ready tickets and their waves (stale: no prediction)",
                "  prompt: /implement #370 as shared tooling (no bridge role), then /pr",
                "Skipped:",
                "#135 has sub-issues",
                "#202 blocked by #201",
                "#204 blocked by #201, #202",
                "#361 not labelled ready-for-agent",
                "#999 closed, or not an issue",
                "Wave 1: 201, 203, 370 · Wave 2: 202 · Wave 3: 204",
            ],
        )

    def test_blocker_outside_the_selection_puts_a_ticket_in_no_wave(self):
        _, out, _ = run("202")
        self.assertIn("#202 is in no wave: blocked by #201, outside the plan", out.splitlines())

    def test_in_flight_by_open_pr(self):
        pr = json.loads(json.dumps(CLOSING_PR))
        pr["closingIssuesReferences"][0]["number"] = 364
        _, out, _ = run("364,367", prs=[pr])
        self.assertIn("#364 in flight (PR #359)", out.splitlines())
        self.assertIn("#367 is in no wave: blocked by #364, #366, outside the plan", out.splitlines())
        self.assertIn("No wave.", out.splitlines())

    def test_in_flight_by_label(self):
        issues = copy_issues()
        issue(366, issues)["labels"]["nodes"].append({"name": "in-progress"})
        _, out, _ = run("366", issues=issues)
        self.assertIn("#366 in flight (label in-progress)", out.splitlines())

    def test_assignees_are_ignored(self):
        issues = copy_issues()
        issue(370, issues)["assignees"] = {"nodes": [{"login": "Alef-Keuffer"}]}
        _, out, _ = run("370", issues=issues)
        self.assertIn("#370 nextwave.py: list ready tickets and their waves (stale: no prediction)", out.splitlines())

    def test_reversed_range_is_an_error(self):
        self.assertEqual(run("303-301")[0], 2)

    def test_malformed_selection_is_an_error(self):
        code, out, err = run("301-x")
        self.assertEqual(code, 2)
        self.assertEqual(out, "")
        self.assertIn("bad selection", err)


class Filters(unittest.TestCase):
    def test_title_substring(self):
        _, out, _ = run("--title", "NEXTWAVE")
        self.assertIn("Wave 1: 370 · Wave 2: 371 · Wave 3: 372 · Wave 4: 374", out.splitlines())
        self.assertNotIn("Skipped:", out)

    def test_label_substring(self):
        _, out, _ = run("--label", "documentation")
        self.assertIn("Wave 1: 349", out.splitlines())

    def test_filters_narrow_a_selection(self):
        _, out, _ = run("201-204", "--title", "Bridge")
        self.assertIn("Wave 1: 203", out.splitlines())


class WaveWarning(unittest.TestCase):
    def test_more_than_eight_tickets_warns_without_a_cap(self):
        issues = copy_issues()
        for number in range(309, 314):
            issue(number, issues)["blockedBy"]["nodes"] = []
        code, out, err = run(issues=issues)
        self.assertEqual(code, 0)
        self.assertIn("Wave 1: 201, 203, 217, 309, 310, 311, 312, 313, 349, 362, 364, 366, 370", out)
        self.assertEqual(err, "warning: wave 1 has 13 tickets, more than 8\n")

    def test_eight_tickets_do_not_warn(self):
        self.assertEqual(run()[2], "")


class Prompts(unittest.TestCase):
    def test_codex_uses_dollar_skills(self):
        _, out, _ = run("201", "--provider", "codex")
        self.assertIn("  prompt: $implement #201 as test driver, then $pr", out.splitlines())

    def test_template(self):
        _, out, _ = run("201", "--template", "{skill}implement #{n} ({title}) as {role}")
        self.assertIn(
            "  prompt: /implement #201 (Ada/SPARK: gold contracts for Run_Context (ADR-0014)) as test driver",
            out.splitlines(),
        )

    def test_unknown_placeholder_is_an_error(self):
        code, out, err = run("201", "--template", "{skill}implement #{number}")
        self.assertEqual(code, 2)
        self.assertEqual(out, "")
        self.assertIn("unknown placeholder {number}", err)

    def test_only_wave_one_gets_prompts(self):
        _, out, _ = run("201,202")
        self.assertNotIn("#202 as", out)

    def test_cycle_puts_its_tickets_in_no_wave(self):
        issues = copy_issues()
        issue(201, issues)["blockedBy"]["nodes"] = [{"number": 202, "state": "OPEN"}]
        _, out, _ = run("201,202", issues=issues)
        self.assertIn("#201 is in no wave: blocked by a cycle", out.splitlines())

    def test_ticket_behind_a_cycle_names_its_blocker(self):
        issues = copy_issues()
        issue(201, issues)["blockedBy"]["nodes"] = [{"number": 202, "state": "OPEN"}]
        issue(204, issues)["blockedBy"]["nodes"] = [{"number": 202, "state": "OPEN"}]
        _, out, _ = run("201,202,204", issues=issues)
        self.assertIn("#202 is in no wave: blocked by a cycle", out.splitlines())
        self.assertIn("#204 is in no wave: blocked by #202, in no wave", out.splitlines())

    def test_chain_behind_a_blocker_outside_the_plan_is_no_cycle(self):
        issues = copy_issues()
        issue(204, issues)["blockedBy"]["nodes"] = [{"number": 202, "state": "OPEN"}]
        _, out, _ = run("202,204", issues=issues)
        self.assertIn("#202 is in no wave: blocked by #201, outside the plan", out.splitlines())
        self.assertIn("#204 is in no wave: blocked by #202, in no wave", out.splitlines())


class PredictionFormat(unittest.TestCase):
    def test_parses_sha_date_and_writes_with_backticks_and_globs(self):
        body = "text\n\nPredicted by /plan-waves at {} on 2026-12-16\nWrites: `tools/nextwave/*.py`, docs/agents/\n".format(SHA)
        self.assertEqual(nextwave.prediction(body), (SHA, "2026-12-16", ["tools/nextwave/*.py", "docs/agents/"]))

    def test_a_note_without_writes_is_no_prediction(self):
        self.assertIsNone(nextwave.prediction("Predicted by /plan-waves at {} on 2026-12-16\n\nmore".format(SHA)))

    def test_patterns_match_files_globs_and_folders(self):
        writes = ["tools/nextwave/*.py", "docs/agents/", "check"]
        self.assertTrue(nextwave.written("tools/nextwave/nextwave.py", writes))
        self.assertTrue(nextwave.written("docs/agents/issue-tracker.md", writes))
        self.assertTrue(nextwave.written("check", writes))
        self.assertFalse(nextwave.written("checks/x", writes))
        self.assertFalse(nextwave.written("docs/adr/0001.md", writes))


class ConflictHold(unittest.TestCase):
    def test_overlap_with_an_open_pr_holds_the_ticket(self):
        issues = predicted(370, "`tools/nextwave/*.py`")
        _, out, _ = run(issues=issues, pr_files={380: ["agent-log/x.md", "tools/nextwave/nextwave.py"]})
        lines = out.splitlines()
        self.assertNotIn(TITLE_370, lines)
        self.assertIn("Held:", lines)
        self.assertIn("#370 would conflict with PR #380 on tools/nextwave/nextwave.py", lines)

    def test_agent_log_alone_is_no_overlap(self):
        issues = predicted(370, "`tools/nextwave/`, `agent-log/`")
        _, out, _ = run(issues=issues, pr_files={380: ["agent-log/x.md"]})
        self.assertIn(TITLE_370, out.splitlines())
        self.assertNotIn("Held:", out)


class Staleness(unittest.TestCase):
    def test_unrelated_merges_leave_a_prediction_fresh(self):
        issues = predicted(370, "`tools/nextwave/`")
        _, out, _ = run(issues=issues, main_changes=["rust/src/main.rs", "agent-log/x.md"])
        self.assertIn(TITLE_370, out.splitlines())

    def test_stale_when_a_predicted_file_changed_on_main(self):
        issues = predicted(370, "`tools/nextwave/`")
        _, out, _ = run(issues=issues, main_changes=["tools/nextwave/test_nextwave.py"])
        self.assertIn(TITLE_370 + " (stale since {})".format(SHA), out.splitlines())

    def test_stale_when_a_blocker_closed_since(self):
        issues = predicted(370, "`tools/nextwave/`")
        issue(370, issues)["blockedBy"]["nodes"] = [
            {"number": 360, "state": "CLOSED", "closedAt": "2026-12-15T23:00:00Z"},
            {"number": 369, "state": "CLOSED", "closedAt": "2026-12-16T09:00:00Z"},
        ]
        _, out, _ = run(issues=issues)
        self.assertIn(TITLE_370 + " (stale since {})".format(SHA), out.splitlines())

    def test_a_blocker_closed_before_leaves_it_fresh(self):
        issues = predicted(370, "`tools/nextwave/`")
        issue(370, issues)["blockedBy"]["nodes"] = [{"number": 360, "state": "CLOSED", "closedAt": "2026-12-15T23:00:00Z"}]
        _, out, _ = run(issues=issues)
        self.assertIn(TITLE_370, out.splitlines())

    def test_no_prediction_is_stale(self):
        _, out, _ = run(issues=copy_issues())
        self.assertIn(TITLE_370 + " (stale: no prediction)", out.splitlines())

    def test_stale_when_git_does_not_know_the_sha(self):
        issues = predicted(370, "`tools/nextwave/`", sha="fedcba9")
        _, out, _ = run(issues=issues)
        self.assertIn(TITLE_370 + " (stale since fedcba9)", out.splitlines())

    def test_the_last_prediction_counts(self):
        issues = predicted(370, "`rust/`", sha="fedcba9")
        issue(370, issues)["body"] += "\nPredicted by /plan-waves at {} on 2026-12-16\nWrites: `tools/nextwave/`\n".format(SHA)
        _, out, _ = run(issues=issues, main_changes=["rust/src/main.rs"])
        self.assertIn(TITLE_370, out.splitlines())


DB_ID_OFFSET = 7000000000


def apply(*argv, blockers=None):
    """Run main with --apply against a fake blocked_by API; return (exit code, stdout, stderr, POSTs).
    blockers is {issue: [blocker numbers]}; an issue's database id is DB_ID_OFFSET + its number."""
    blockers = {n: list(b) for n, b in (blockers or {}).items()}
    posts = []
    issue_path = re.compile(r"repos/\{owner\}/\{repo\}/issues/(\d+)$")
    blocked_by_path = re.compile(r"repos/\{owner\}/\{repo\}/issues/(\d+)/dependencies/blocked_by$")

    def gh(*args):
        issue_match, blocked_match = issue_path.match(args[1]), blocked_by_path.match(args[1])
        if args[0] == "api" and issue_match and args[2:] == ("--jq", ".id"):
            return "{}\n".format(DB_ID_OFFSET + int(issue_match.group(1)))
        if args[0] == "api" and blocked_match and args[2:4] == ("--method", "POST"):
            child, blocker = int(blocked_match.group(1)), int(args[5].split("=")[1]) - DB_ID_OFFSET
            posts.append((child, blocker))
            blockers.setdefault(child, []).append(blocker)
            return json.dumps({"number": child})
        if args[0] == "api" and blocked_match and args[2:] == ("--paginate", "--jq", ".[].number"):
            return "".join("{}\n".format(b) for b in blockers.get(int(blocked_match.group(1)), []))
        raise AssertionError("unexpected gh call: {}".format(args))

    out, err = StringIO(), StringIO()
    with mock.patch.object(nextwave, "gh", gh), redirect_stdout(out), redirect_stderr(err):
        try:
            code = nextwave.main(["--apply", *argv])
        except SystemExit as stop:
            code = stop.code
    return code, out.getvalue(), err.getvalue(), posts


class Apply(unittest.TestCase):
    def test_adds_exactly_the_accepted_links(self):
        code, out, err, posts = apply("365:364", "368:367")
        self.assertEqual(code, 0)
        self.assertEqual(err, "")
        self.assertEqual(posts, [(365, 364), (368, 367)])
        self.assertEqual(out.splitlines(), ["#365 blocked by #364: added", "#368 blocked by #367: added"])

    def test_an_existing_link_is_left_alone(self):
        code, out, _, posts = apply("365:364", blockers={365: [364]})
        self.assertEqual(code, 0)
        self.assertEqual(posts, [])
        self.assertEqual(out.splitlines(), ["#365 blocked by #364: already there"])

    def test_the_same_link_twice_is_added_once(self):
        _, out, _, posts = apply("365:364,365:364")
        self.assertEqual(posts, [(365, 364)])
        self.assertEqual(out.splitlines(), ["#365 blocked by #364: added", "#365 blocked by #364: already there"])

    def test_malformed_link_is_an_error_before_any_write(self):
        for bad in ("365", "365:x", "365:365"):
            code, out, err, posts = apply("368:367", bad)
            self.assertEqual((code, out, posts), (2, "", []), bad)
            self.assertIn("bad link", err)

    def test_apply_takes_no_selection(self):
        code, _, err, posts = apply("365:364", "--title", "nextwave")
        self.assertEqual((code, posts), (2, []))
        self.assertIn("--apply", err)


MERGED = [json.loads(line) for line in (TESTDATA / "merged-prs.jsonl").read_text(encoding="utf-8").splitlines()]


def with_writes(issues, writes):
    """issues with a prediction appended to each body in writes ({number: Writes text})."""
    issues = json.loads(json.dumps(issues))
    for item in issues:
        if item["number"] in writes:
            item["body"] += "\n\nPredicted by /plan-waves at {} on 2026-12-16\nWrites: {}\n".format(SHA, writes[item["number"]])
    return issues


def lint(*argv, issues=ISSUES, merged=MERGED, tracked=(), pr_files=None):
    """Run main with --lint on recorded open issues and merged PRs, with origin/main tracking
    tracked and `gh pr diff` giving pr_files ({pr: [file]}); return (exit code, stdout, stderr)."""

    def gh(*args):
        if args[:2] == ("api", "graphql"):
            query = next(a for a in args if a.startswith("query="))
            nodes = merged if "pullRequests" in query else issues
            return "".join(json.dumps(n) + "\n" for n in nodes)
        if args[:2] == ("pr", "diff") and args[3:] == ("--name-only",):
            return "".join(f + "\n" for f in (pr_files or {})[int(args[2])])
        raise AssertionError("unexpected gh call: {}".format(args))

    def git(*args):
        if args[0] == "fetch":
            return ""
        if args == ("ls-tree", "-r", "--name-only", "origin/main"):
            return "".join(f + "\n" for f in tracked)
        raise AssertionError("unexpected git call: {}".format(args))

    out, err = StringIO(), StringIO()
    with mock.patch.object(nextwave, "gh", gh), mock.patch.object(nextwave, "git", git), \
            redirect_stdout(out), redirect_stderr(err):
        try:
            code = nextwave.main(["--lint", *argv])
        except SystemExit as stop:
            code = stop.code
    return code, out.getvalue(), err.getvalue()


def closing(pr, issue_writes):
    """MERGED with the tickets closed by PR #pr given predictions ({number: Writes text})."""
    merged = json.loads(json.dumps(MERGED))
    refs = next(p for p in merged if p["number"] == pr)["closingIssuesReferences"]
    refs["nodes"] = with_writes(refs["nodes"], issue_writes)
    return merged


class Lint(unittest.TestCase):
    def test_nothing_found_still_exits_zero(self):
        code, out, err = lint()
        self.assertEqual((code, err), (0, ""))
        self.assertEqual(out.splitlines(), ["Missing links:", "(none)", "Prediction misses:", "(none)"])

    def test_overlapping_writes_without_a_link(self):
        issues = with_writes(ISSUES, {364: "`showcase/`", 366: "`showcase/overview/browser.test.js`", 370: "`tools/nextwave/`"})
        code, out, _ = lint(issues=issues)
        self.assertEqual(code, 0)
        self.assertIn("#364 and #366 both write showcase/overview/browser.test.js", out.splitlines())
        self.assertEqual(out.count(" both write "), 1)

    def test_linked_pairs_are_skipped_either_way(self):
        issues = with_writes(ISSUES, {201: "`ada/`", 202: "`ada/src/`"})
        self.assertNotIn(" both write ", lint(issues=issues)[1])
        issue(202, issues)["blockedBy"]["nodes"] = []
        issue(201, issues)["blockedBy"]["nodes"] = [{"number": 202, "state": "OPEN"}]
        self.assertNotIn(" both write ", lint(issues=issues)[1])

    def test_globs_overlap_through_a_tracked_file(self):
        issues = with_writes(ISSUES, {364: "`a/*.py`", 366: "`a/x*`"})
        self.assertNotIn(" both write ", lint(issues=issues)[1])
        _, out, _ = lint(issues=issues, tracked=["a/y.py", "a/x.py", "a/x.md"])
        self.assertIn("#364 and #366 both write a/x.py", out.splitlines())

    def test_a_chain_of_blockers_is_a_link(self):
        issues = with_writes(ISSUES, {201: "`ada/`", 203: "`ada/src/`"})
        issue(203, issues)["blockedBy"]["nodes"] = [{"number": 202, "state": "OPEN"}]
        self.assertNotIn(" both write ", lint(issues=issues)[1])
        issue(202, issues)["blockedBy"]["nodes"] = [{"number": 201, "state": "CLOSED"}]
        self.assertIn("#201 and #203 both write ada/src/", lint(issues=issues)[1].splitlines())

    def test_agent_log_and_unready_tickets_are_skipped(self):
        issues = with_writes(ISSUES, {364: "`agent-log/`", 366: "`agent-log/`, `x.md`", 361: "`x.md`"})
        self.assertNotIn(" both write ", lint(issues=issues)[1])

    def test_files_changed_outside_the_prediction(self):
        merged = closing(395, {372: "`.claude/skills/plan-waves/`, `tools/nextwave/*.py`"})
        code, out, _ = lint(merged=merged)
        self.assertEqual(code, 0)
        self.assertIn(
            "PR #395 (#372): .agents/skills/plan-waves, tools/nextwave/README.md", out.splitlines()
        )
        self.assertNotIn("agent-log", out)

    def test_a_pr_over_the_page_of_files_is_read_whole(self):
        merged = closing(395, {372: "`.claude/`, `.agents/`, `tools/nextwave/`"})
        next(p for p in merged if p["number"] == 395)["files"]["totalCount"] = 101
        files = [f["path"] for f in MERGED[0]["files"]["nodes"]] + ["site/extra.py"]
        _, out, _ = lint(merged=merged, pr_files={395: files})
        self.assertIn("PR #395 (#372): site/extra.py", out.splitlines())

    def test_a_pr_inside_its_prediction_or_without_one_is_skipped(self):
        merged = closing(394, {365: "`.github/`, `AGENTS.md`, `TEST.md`, `check`, `showcase/`"})
        self.assertEqual(lint(merged=merged)[1].splitlines()[-2:], ["Prediction misses:", "(none)"])

    def test_lint_takes_no_selection(self):
        code, out, err = lint("370")
        self.assertEqual((code, out), (2, ""))
        self.assertIn("--lint", err)
