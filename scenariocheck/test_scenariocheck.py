"""Tests of scenariocheck: hand-made expected and actual logs, written to a
folder each, give each verdict and exit code of TEST.md, section 3.2.
Run: python3 -m unittest discover scenariocheck
"""

import contextlib
import io
import tempfile
import unittest
from pathlib import Path

import scenariocheck

# A car crosses the span: safe, and its own expected log.
CROSSING = 'In(Road, SpanOccupied)\nIn(Road, SpanClear)\n'
CROSSED = 'In(Road, SpanOccupied)  # 0 ms\nIn(Road, SpanClear)  # 5000 ms\n'
# Two alternatives: the car crosses, or it only drives onto the span.
EITHER = 'In(Road, SpanOccupied)\nIn(Road, SpanClear)\nor\nIn(Road, SpanOccupied)\n'
ONTO = 'In(Road, SpanOccupied)  # 0 ms\n'


class Folders:
    """A folder of expected logs and a folder of actual logs, and scenariocheck's
    exit code and output on them."""

    def __init__(self, test):
        tmp = tempfile.TemporaryDirectory()
        test.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.scenarios, self.actuals = root / 'scenarios', root / 'actuals'
        self.scenarios.mkdir()
        self.actuals.mkdir()

    def expected(self, name, text):
        (self.scenarios / f'{name}.expected.txt').write_text(text, encoding='utf-8')

    def actual(self, name, text):
        (self.actuals / f'{name}.actual.txt').write_text(text, encoding='utf-8')

    def runs(self, name, texts):
        for k, text in enumerate(texts, 1):
            self.actual(f'{name}.run{k}', text)

    def check(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = scenariocheck.main([str(self.scenarios), str(self.actuals)])
        return code, out.getvalue()


class ScenarioCheck(unittest.TestCase):
    def setUp(self):
        self.f = Folders(self)

    def test_pass(self):
        self.f.expected('s1', CROSSING)
        self.f.actual('s1', CROSSED)
        code, out = self.f.check()
        self.assertEqual(code, 0, out)
        self.assertIn('ok    s1.actual.txt', out)

    def test_tracecheck_failure(self):
        self.f.expected('s1', CROSSING)
        self.f.actual('s1', ONTO)
        code, out = self.f.check()
        self.assertEqual(code, 1, out)
        self.assertIn('FAIL  s1.actual.txt', out)
        self.assertIn('but the log has ended', out)

    # Verifies: P1, D10
    def test_safety_violation_in_a_gap(self):
        self.f.expected('s1', '...\n')
        self.f.actual('s1', 'Out(Span, Motor(Raise))  # 0 ms\n')
        code, out = self.f.check()
        self.assertEqual(code, 1, out)
        self.assertIn('FAIL  s1.actual.txt', out)
        self.assertIn('P1 broken at line 1', out)

    def test_alternative_tally(self):
        self.f.expected('s3', EITHER)
        self.f.runs('s3', [CROSSED] * 7 + [ONTO] * 3)
        code, out = self.f.check()
        self.assertEqual(code, 0, out)
        self.assertIn('s3: 10 runs; alternative 1: 7, alternative 2: 3', out)

    def test_fewer_than_10_runs(self):
        self.f.expected('s3', EITHER)
        self.f.runs('s3', [CROSSED] * 9)
        code, out = self.f.check()
        self.assertEqual(code, 1, out)
        self.assertIn('FAIL  s3: 9 of 10 runs', out)

    def test_one_actual_log_for_a_scenario_with_alternatives(self):
        self.f.expected('s3', EITHER)
        self.f.actual('s3', CROSSED)
        code, out = self.f.check()
        self.assertEqual(code, 1, out)
        self.assertIn('FAIL  s3: 0 of 10 runs', out)
        self.assertIn('FAIL  s3.actual.txt: no expected log', out)

    def test_missing_actual_log(self):
        self.f.expected('s1', CROSSING)
        self.f.expected('s2', CROSSING)
        self.f.actual('s1', CROSSED)
        code, out = self.f.check()
        self.assertEqual(code, 1, out)
        self.assertIn('FAIL  s2: no actual log', out)

    def test_stray_actual_log(self):
        self.f.expected('s1', CROSSING)
        self.f.actual('s1', CROSSED)
        self.f.actual('s9', CROSSED)
        code, out = self.f.check()
        self.assertEqual(code, 1, out)
        self.assertIn('FAIL  s9.actual.txt: no expected log', out)

    def test_unreadable_actual_log(self):
        self.f.expected('s1', CROSSING)
        self.f.actual('s1', 'In(Road, SpanOccupied)\n')  # no time
        code, out = self.f.check()
        self.assertEqual(code, 2, out)
        self.assertIn('ERROR s1.actual.txt', out)

    def test_line_not_in_the_message_table(self):
        self.f.expected('s1', '...\n')
        self.f.actual('s1', 'In(Road, Nonsense)  # 0 ms\n')
        code, out = self.f.check()
        self.assertEqual(code, 2, out)
        self.assertIn('ERROR s1.actual.txt', out)

    def test_actual_log_that_cannot_be_opened(self):
        self.f.expected('s1', CROSSING)
        (self.f.actuals / 's1.actual.txt').mkdir()
        code, out = self.f.check()
        self.assertEqual(code, 2, out)
        self.assertIn('ERROR s1.actual.txt', out)

    def test_unreadable_expected_log(self):
        self.f.expected('s1', 'In(Road, SpanClear)  within 100 of t9\n')
        self.f.actual('s1', CROSSED)
        code, out = self.f.check()
        self.assertEqual(code, 2, out)
        self.assertIn('ERROR s1.expected.txt', out)
        self.assertNotIn('no expected log', out)

    def test_folders_that_cannot_be_read(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            self.assertEqual(scenariocheck.main([str(self.f.scenarios)]), 2)
            self.assertEqual(scenariocheck.main([str(self.f.scenarios / 'missing'), str(self.f.actuals)]), 2)
            self.assertEqual(scenariocheck.main([str(self.f.scenarios), str(self.f.actuals)]), 2)  # no expected log


if __name__ == '__main__':
    unittest.main()
