"""Tests of capture: hand-made expected and actual logs, captured into a folder of
runs, give the JSON files the player reads.
Run: python3 -m unittest discover site
"""

import json
import tempfile
import unittest
from pathlib import Path

import capture

CROSSING = 'In(Road, SpanOccupied)\nIn(Road, SpanClear)\n'
CROSSED = 'In(Road, SpanOccupied)  # 0 ms\nIn(Road, SpanClear)  # 5000 ms\n'
# Two alternatives: the car crosses, or it only drives onto the span.
EITHER = 'In(Road, SpanOccupied)\nIn(Road, SpanClear)\nor\nIn(Road, SpanOccupied)\n'
ONTO = 'In(Road, SpanOccupied)  # 0 ms\n'
# Unsafe: the road light turns green while the barriers are not confirmed up (P14).
GREEN_EARLY = 'Out(Road, Barriers(Down))  # 0 ms\nOut(Road, Light(Green))  # 100 ms\n'


class Capture(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.scenarios, self.actuals, self.out = root / 'scenarios', root / 'actuals', root / 'runs'
        self.scenarios.mkdir()
        self.actuals.mkdir()

    def write(self, folder, name, text):
        (folder / name).write_text(text, encoding='utf-8')

    def run_capture(self):
        capture.capture(self.scenarios, self.actuals, self.out, 'abc123', '2026-12-09')
        return json.loads((self.out / 'index.json').read_text(encoding='utf-8'))

    def read(self, name):
        return json.loads((self.out / f'{name}.json').read_text(encoding='utf-8'))

    def test_one_run_carries_its_lines_sha_date_and_both_verdicts(self):
        self.write(self.scenarios, 's1.expected.txt', CROSSING)
        self.write(self.actuals, 's1.actual.txt', CROSSED)
        index = self.run_capture()
        self.assertEqual(index, {'sha': 'abc123', 'date': '2026-12-09',
                                 'scenarios': [{'name': 's1', 'runs': 1, 'passed': True}]})
        s1 = self.read('s1')
        self.assertEqual((s1['name'], s1['sha'], s1['date'], s1['alternatives']), ('s1', 'abc123', '2026-12-09', 1))
        (run,) = s1['runs']
        self.assertEqual(run['file'], 's1.actual.txt')
        self.assertEqual(run['lines'], [[0, 'In(Road, SpanOccupied)'], [5000, 'In(Road, SpanClear)']])
        self.assertEqual(run['tracecheck'], {'matched': 1, 'problems': []})
        self.assertEqual(run['safetycheck'], [])
        self.assertEqual((self.out / 's1.actual.txt').read_text(encoding='utf-8'), CROSSED)

    def test_a_scenario_with_alternatives_keeps_every_run_and_the_alternative_it_matched(self):
        self.write(self.scenarios, 's7.expected.txt', EITHER)
        self.write(self.actuals, 's7.run1.actual.txt', CROSSED)
        self.write(self.actuals, 's7.run2.actual.txt', ONTO)
        self.write(self.actuals, 's7.run10.actual.txt', ONTO)
        self.run_capture()
        s7 = self.read('s7')
        self.assertEqual(s7['alternatives'], 2)
        self.assertEqual([r['file'] for r in s7['runs']],
                         ['s7.run1.actual.txt', 's7.run2.actual.txt', 's7.run10.actual.txt'])
        self.assertEqual([r['tracecheck']['matched'] for r in s7['runs']], [1, 2, 2])

    def test_failing_verdicts_are_recorded_not_raised(self):
        self.write(self.scenarios, 's2.expected.txt', CROSSING)
        self.write(self.actuals, 's2.actual.txt', GREEN_EARLY)
        index = self.run_capture()
        self.assertEqual(index['scenarios'], [{'name': 's2', 'runs': 1, 'passed': False}])
        (run,) = self.read('s2')['runs']
        self.assertIsNone(run['tracecheck']['matched'])
        self.assertTrue(run['tracecheck']['problems'])
        self.assertTrue(any(v.startswith('P14') for v in run['safetycheck']), run['safetycheck'])

    def test_scenarios_come_in_their_number_order(self):
        for name in ('s10_b', 's2_a', 's1_c'):
            self.write(self.scenarios, f'{name}.expected.txt', CROSSING)
            self.write(self.actuals, f'{name}.actual.txt', CROSSED)
        index = self.run_capture()
        self.assertEqual([s['name'] for s in index['scenarios']], ['s1_c', 's2_a', 's10_b'])

    def test_an_expected_log_with_no_actual_log_stops_the_capture(self):
        self.write(self.scenarios, 's1.expected.txt', CROSSING)
        with self.assertRaises(FileNotFoundError):
            self.run_capture()


if __name__ == '__main__':
    unittest.main()
