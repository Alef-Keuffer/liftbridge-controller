"""Tests of capture: hand-made expected and actual logs, captured into a folder of
runs, give the JSON files the player reads.
Run: python3 -m unittest discover site
"""

import json
import subprocess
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

    def test_each_line_carries_the_ids_of_the_expected_line_it_matched(self):
        self.write(self.scenarios, 's4.expected.txt',
                   '# Expected log of S4.\n# Verifies: J1, P1 to P3; T1,\n# T2.\n\n'
                   '...\nIn(Road, SpanOccupied)  # T1: car 1 drives on; P13\n'
                   'Out(Road, Light(Red))  # BARRIER_TIME\nIn(Road, SpanClear)\n'
                   'or\nIn(Road, SpanOccupied)  # T5\n')
        self.write(self.actuals, 's4.run1.actual.txt',
                   'Out(Road, Light(Green))  # 0 ms\nIn(Road, SpanOccupied)  # 10 ms\n'
                   'Out(Road, Light(Red))  # 20 ms\nIn(Road, SpanClear)  # 30 ms\n')
        self.write(self.actuals, 's4.run2.actual.txt', ONTO)
        self.write(self.actuals, 's4.run3.actual.txt', GREEN_EARLY)
        self.run_capture()
        s4 = self.read('s4')
        self.assertEqual(s4['verifies'], 'J1, P1 to P3; T1, T2.')
        # run1: a "..." gap, a commented match, a comment with no id, an uncommented match;
        # run2 matches the second alternative; run3 matches none, so no line has ids.
        self.assertEqual([r['ids'] for r in s4['runs']],
                         [[[], ['T1', 'P13'], [], []], [['T5']], [[], []]])


class IdIndex(unittest.TestCase):
    def test_tags_and_spec_rows_give_each_id_its_locations(self):
        files = {
            'SPEC.md': '# Spec\nT1 is mentioned in prose.\n| P1 | safety | never |\n'
                       '    Open --> Closing: T1 Revoke / Light(Red)\n',
            'TEST.md': '| S1 | `s1_main.txt` | a car | J1 |\n',
            'model/LiftBridge.tla': '\\* Implements: T1 (Open -> Closing: P9)\nT1_Road ==\n',
            'ada/src/system/road_controller.adb': '--  Implements: P1, T1,\n--  D3\nbegin\n'
                                                  '   --  Implements: TEST.md section 3.1, P1\n',
            'ada/tests/src/road_tests.adb': '   --  Verifies: T1\n',
        }
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, text in files.items():
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                (root / name).write_text(text, encoding='utf-8')
            index = capture.id_index(root)
        road = 'ada/src/system/road_controller.adb'
        self.assertEqual(index['T1'], {'spec': [['SPEC.md', 4]], 'tla': [['model/LiftBridge.tla', 1]],
                                       'ada': [[road, 1]], 'aunit': [['ada/tests/src/road_tests.adb', 1]]})
        self.assertEqual(index['P1'], {'spec': [['SPEC.md', 3]], 'tla': [], 'ada': [[road, 1], [road, 4]],
                                       'aunit': []})
        self.assertEqual(index['D3']['ada'], [[road, 1]])
        self.assertEqual(index['S1']['spec'], [['TEST.md', 1]])
        self.assertNotIn('P9', index)  # an id inside a tag's parentheses is a note, not a tag


class CopySources(unittest.TestCase):
    """Source panel, Q1, Q17: a capture ships the files its links cite."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root, self.out = Path(tmp.name) / 'repo', Path(tmp.name) / 'runs' / 'src'
        self.files = {'SPEC.md': b'| P1 | safety |\n', 'ada/src/system/road_controller.adb': b'--  Implements: P1\r\n\xc3\xa9\n'}
        for name, data in self.files.items():
            (self.root / name).parent.mkdir(parents=True, exist_ok=True)
            (self.root / name).write_bytes(data)

    def test_every_cited_path_of_the_index_is_copied_byte_identical(self):
        index = {'P1': {'spec': [['SPEC.md', 1]], 'tla': [], 'aunit': [],
                        'ada': [['ada/src/system/road_controller.adb', 1], ['ada/src/system/road_controller.adb', 9]]}}
        paths = capture.cited_paths(index)
        self.assertEqual(paths, ['SPEC.md', 'ada/src/system/road_controller.adb'])
        capture.copy_sources(self.root, paths, self.out)
        for name, data in self.files.items():
            self.assertEqual((self.out / name).read_bytes(), data)

    def test_a_file_no_longer_cited_is_removed(self):
        stale = self.out / 'ada' / 'src' / 'old.adb'
        stale.parent.mkdir(parents=True)
        stale.write_text('--  Implements: P9\n', encoding='utf-8')
        capture.copy_sources(self.root, ['SPEC.md'], self.out)
        self.assertFalse(stale.exists())
        self.assertEqual(sorted(p.relative_to(self.out).as_posix() for p in self.out.rglob('*') if p.is_file()),
                         ['SPEC.md'])


class Uncommitted(unittest.TestCase):
    """A capture copies files at the captured SHA, so it refuses changes not committed."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for args in (['init', '-q'], ['config', 'user.email', 't@t'], ['config', 'user.name', 't']):
            subprocess.run(['git', '-C', str(self.root), *args], check=True)
        for name in ('cited.md', 'other.md'):
            (self.root / name).write_text('x\n', encoding='utf-8')
        subprocess.run(['git', '-C', str(self.root), 'add', '.'], check=True)
        subprocess.run(['git', '-C', str(self.root), 'commit', '-qm', 'base'], check=True)

    def test_a_changed_path_is_reported_and_a_clean_one_is_not(self):
        (self.root / 'cited.md').write_text('y\n', encoding='utf-8')
        self.assertIn('cited.md', capture.uncommitted(['cited.md'], self.root))
        self.assertEqual(capture.uncommitted(['other.md'], self.root), '')

    def test_no_paths_checks_nothing_not_the_whole_tree(self):
        (self.root / 'other.md').write_text('y\n', encoding='utf-8')
        self.assertEqual(capture.uncommitted([], self.root), '')


if __name__ == '__main__':
    unittest.main()
