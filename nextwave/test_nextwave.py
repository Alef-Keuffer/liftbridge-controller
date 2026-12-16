"""Tests for nextwave on `gh` output recorded on 2026-12-16 (testdata/, no network)."""

import json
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


def run(*argv, issues=ISSUES, prs=PRS):
    """Run main on recorded gh output; return (exit code, stdout, stderr)."""

    def gh(*args):
        if args[:2] == ("api", "graphql"):
            return "".join(json.dumps(i) + "\n" for i in issues)
        if args[:2] == ("pr", "list"):
            return json.dumps(prs)
        raise AssertionError("unexpected gh call: {}".format(args))

    out, err = StringIO(), StringIO()
    with mock.patch.object(nextwave, "gh", gh), redirect_stdout(out), redirect_stderr(err):
        code = nextwave.main(list(argv))
    return code, out.getvalue(), err.getvalue()


def copy_issues():
    return json.loads(json.dumps(ISSUES))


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
        self.assertLess(lines.index("#370 nextwave.py: list ready tickets and their waves"), lines.index(WAVES))
        self.assertNotIn("Skipped:", out)


class Selection(unittest.TestCase):
    def test_numbers_ranges_and_skip_reasons(self):
        code, out, _ = run("201-204,370", "135", "361", "999")
        self.assertEqual(code, 0)
        self.assertEqual(
            out.splitlines(),
            [
                "Ready:",
                "#201 Ada/SPARK: gold contracts for Run_Context (ADR-0014)",
                "  prompt: /implement #201 as test driver, then /pr",
                "#203 Ada/SPARK: gold contracts for Bridge_Main speed parsing (ADR-0014)",
                "  prompt: /implement #203 as test driver, then /pr",
                "#370 nextwave.py: list ready tickets and their waves",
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
        self.assertIn("#370 nextwave.py: list ready tickets and their waves", out.splitlines())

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
