"""Tests of capture: hand-made expected and actual logs, captured into a folder of
runs, give the JSON files the player reads.
Run: python3 -m unittest discover site
"""

import datetime
import json
import os
import subprocess
import sys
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

    def run_capture(self, implementation='ada'):
        capture.capture(self.scenarios, self.actuals, self.out, 'abc123', '2026-12-09', implementation)
        return json.loads((self.out / 'index.json').read_text(encoding='utf-8'))

    def read(self, name):
        return json.loads((self.out / f'{name}.json').read_text(encoding='utf-8'))

    def test_one_run_carries_its_lines_sha_date_and_both_verdicts(self):
        self.write(self.scenarios, 's1.expected.txt', CROSSING)
        self.write(self.actuals, 's1.actual.txt', CROSSED)
        index = self.run_capture()
        self.assertEqual(index, {'sha': 'abc123', 'date': '2026-12-09', 'implementation': 'ada',
                                 'scenarios': [{'name': 's1', 'runs': 1, 'passed': True,
                                                'tracecheck': True, 'safetycheck': True}]})
        s1 = self.read('s1')
        self.assertEqual((s1['name'], s1['sha'], s1['date'], s1['implementation'], s1['alternatives']),
                         ('s1', 'abc123', '2026-12-09', 'ada', 1))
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
        self.assertEqual(index['scenarios'], [{'name': 's2', 'runs': 1, 'passed': False,
                                               'tracecheck': False, 'safetycheck': False}])
        (run,) = self.read('s2')['runs']
        self.assertIsNone(run['tracecheck']['matched'])
        self.assertTrue(run['tracecheck']['problems'])
        self.assertTrue(any(v.startswith('P14') for v in run['safetycheck']), run['safetycheck'])

    def test_a_java_or_rust_capture_names_its_implementation(self):
        # Q7: Java and Rust write the same actual-log format, captured the same way.
        self.write(self.scenarios, 's1.expected.txt', CROSSING)
        self.write(self.actuals, 's1.actual.txt', CROSSED)
        for implementation in ('java', 'rust'):
            index = self.run_capture(implementation)
            self.assertEqual((index['implementation'], self.read('s1')['implementation']),
                             (implementation, implementation))
            self.assertEqual(index['scenarios'][0]['passed'], True)

    def test_a_log_can_pass_tracecheck_and_fail_safetycheck(self):
        # Q23: the summary table counts the two verdicts apart.
        self.write(self.scenarios, 's3.expected.txt', '...\n')
        self.write(self.actuals, 's3.actual.txt', GREEN_EARLY)
        (entry,) = self.run_capture('rust')['scenarios']
        self.assertEqual((entry['tracecheck'], entry['safetycheck'], entry['passed']), (True, False, False))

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
        self.assertEqual(s4['verifies_ids'], ['J1', 'P1', 'P2', 'P3', 'T1', 'T2'])
        # run1: a "..." gap, a commented match, a comment with no id, an uncommented match;
        # run2 matches the second alternative; run3 matches none, so no line has ids.
        self.assertEqual([r['ids'] for r in s4['runs']],
                         [[[], ['T1', 'P13'], [], []], [['T5']], [[], []]])

    def test_each_id_lists_every_scenario_line_that_exercises_it(self):
        # Q3: the reverse index, [scenario, run file, step], step 1 being the log's first line.
        self.write(self.scenarios, 's2_a.expected.txt', 'In(Road, SpanOccupied)  # T1; P13\n...\n'
                                                        'In(Road, SpanClear)  # T2, T1\n')
        self.write(self.actuals, 's2_a.actual.txt', 'In(Road, SpanOccupied)  # 0 ms\n'
                                                    'Out(Road, Light(Red))  # 5 ms\nIn(Road, SpanClear)  # 10 ms\n')
        self.write(self.scenarios, 's10_b.expected.txt', EITHER.replace('SpanClear)', 'SpanClear)  # T1'))
        self.write(self.actuals, 's10_b.run1.actual.txt', CROSSED)
        self.write(self.actuals, 's10_b.run2.actual.txt', GREEN_EARLY)  # matches nothing: no line is listed
        lines = capture.capture(self.scenarios, self.actuals, self.out, 'abc123', '2026-12-09', 'ada')
        self.assertEqual(lines, {'T1': [['s2_a', 's2_a.actual.txt', 1], ['s2_a', 's2_a.actual.txt', 3],
                                        ['s10_b', 's10_b.run1.actual.txt', 2]],
                                 'P13': [['s2_a', 's2_a.actual.txt', 1]],
                                 'T2': [['s2_a', 's2_a.actual.txt', 3]]})

    def test_each_line_carries_the_expected_line_it_matched_with_its_bounds_measured(self):
        self.write(self.scenarios, 's6.expected.txt',
                   '# Expected log of S6.\n# Verifies: P4\n'
                   '...                              # cars cross\n'
                   't1: In(River, ApproachOccupied)  # T9: boat 1 at the approach\n'
                   'Out(River, Request)\n'
                   'Out(River, Signal(Green))  within 30000 of t1  # P4: BOAT_WAIT_LIMIT\n'
                   'Out(River, StopTimer)  after 1000 of t1  within 40000 of t1\n'
                   '...\n')
        self.write(self.actuals, 's6.run1.actual.txt',
                   'Out(Road, Light(Green))  # 0 ms\nOut(Road, Light(Red))  # 5 ms\n'
                   'In(River, ApproachOccupied)  # 100 ms\nOut(River, Request)  # 110 ms\n'
                   'Out(River, Signal(Green))  # 25100 ms\nOut(River, StopTimer)  # 26100 ms\n'
                   'Out(Road, Light(Green))  # 30000 ms\n')
        self.write(self.actuals, 's6.run2.actual.txt', ONTO)
        self.run_capture()
        matched, unmatched = self.read('s6')['runs']
        gap = {'line': 3, 'narration': 'cars cross', 'label': None, 'bounds': [], 'gap': True}
        self.assertEqual(matched['expected'], [
            gap, gap,
            {'line': 4, 'narration': 'T9: boat 1 at the approach', 'label': 't1', 'bounds': [], 'gap': False},
            {'line': 5, 'narration': '', 'label': None, 'bounds': [], 'gap': False},
            {'line': 6, 'narration': 'P4: BOAT_WAIT_LIMIT', 'label': None, 'gap': False,
             'bounds': [{'kind': 'within', 'ms': 30000, 'of': 't1', 'measured': 25000}]},
            {'line': 7, 'narration': '', 'label': None, 'gap': False,
             'bounds': [{'kind': 'after', 'ms': 1000, 'of': 't1', 'measured': 26000},
                        {'kind': 'within', 'ms': 40000, 'of': 't1', 'measured': 26000}]},
            {'line': 8, 'narration': '', 'label': None, 'bounds': [], 'gap': True},  # a gap at the end
        ])
        self.assertEqual(unmatched['expected'], [None])  # no alternative matched: nothing to show


class CodeLines(unittest.TestCase):
    """Q23: decision-function lines, the non-blank, non-comment lines of a controller."""

    def lines_of(self, language, text):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'controller'
            path.write_text(text, encoding='utf-8')
            return capture.code_lines(path, language)

    def test_ada_comments_and_blank_lines_are_not_counted(self):
        text = ('--  Implements: T1\npackage body Road_Controller is\n\n'
                '   --  a comment\n   X : Integer := 1;  --  trailing\nend Road_Controller;\n   \n')
        self.assertEqual(self.lines_of('ada', text), 3)

    def test_java_line_block_and_doc_comments_are_not_counted(self):
        text = ('// Implements: T1\npackage liftbridge;\n\n/**\n * The road controller.\n */\n'
                'public final class RoadController {\n    /* one line */\n    int x = 1; // trailing\n'
                '    /* opens\n       closes */ int y = 2;\n    /* a */ /* b */\n}\n')
        self.assertEqual(self.lines_of('java', text), 5)

    def test_rust_doc_comments_and_the_inline_test_module_are_not_counted(self):
        text = ('//! The road controller.\n/// A state.\npub enum State {\n    Open, // trailing\n}\n\n'
                '#[cfg(test)]\nmod tests {\n    fn t() {}\n}\n')
        self.assertEqual(self.lines_of('rust', text), 3)


class Languages(unittest.TestCase):
    """Q7, Q23: the three implementations, their one command and their controllers."""

    def test_each_one_command_is_the_one_test_md_names(self):
        section = capture.ROOT.joinpath('TEST.md').read_text(encoding='utf-8').split('### 3.2', 1)[1].split('### 3.3')[0]
        self.assertEqual([lang.name for lang in capture.LANGUAGES], ['ada', 'java', 'rust'])
        self.assertEqual([capture.command_text(lang) for lang in capture.LANGUAGES],
                         ['alr test', 'mvn verify', 'cargo test && cargo clippy --all-targets -- -D warnings'])
        for lang in capture.LANGUAGES:
            self.assertIn(f'| `{lang.name}/` | `{capture.command_text(lang)}`', section)

    def test_each_check_is_named_in_its_test_md_row_or_the_text_every_row_shares(self):
        # What the summary table says a one command checks is what TEST.md says, not more.
        section = capture.ROOT.joinpath('TEST.md').read_text(encoding='utf-8').split('### 3.2', 1)[1].split('### 3.3')[0]
        shared = section.split('| Folder |', 1)[0].rsplit('\n\n', 2)[-2]  # the paragraph the table closes
        self.assertIn('runs scenariocheck as its last test', shared)
        for lang in capture.LANGUAGES:
            row = next(line for line in section.splitlines() if line.startswith(f'| `{lang.name}/` |'))
            for check in lang.checks:
                with self.subTest(language=lang.name, check=check):
                    self.assertTrue(check.lower() in row.lower() or check.lower() in shared.lower(), check)

    def test_the_controllers_are_the_road_river_and_span_files_of_each_repository_folder(self):
        for lang in capture.LANGUAGES:
            self.assertEqual(len(lang.controllers), 6 if lang.name == 'ada' else 3, lang.name)
            for path in lang.controllers:
                self.assertTrue(path.startswith(lang.name + '/'), path)
                self.assertRegex(path.lower(), r'(road|river|span)_?controller\.(ads|adb|java|rs)$')
                self.assertGreater(capture.code_lines(capture.ROOT / path, lang.name), 50, path)


    def test_run_names_some_languages_all_three_or_refuses_an_unknown_one(self):
        self.assertEqual([lang.name for lang in capture.chosen(['rust', 'java'])], ['java', 'rust'])
        self.assertEqual([lang.name for lang in capture.chosen([])], ['ada', 'java', 'rust'])
        with self.assertRaisesRegex(capture.CaptureError, 'cobol'):
            capture.chosen(['cobol'])


class IdIndex(unittest.TestCase):
    def index_of(self, files):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, text in {'SPEC.md': '', 'TEST.md': '', 'model/LiftBridge.tla': '', **files}.items():
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                (root / name).write_text(text, encoding='utf-8')
            return capture.id_index(root)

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
        index = self.index_of(files)
        road = 'ada/src/system/road_controller.adb'
        self.assertEqual(index['T1'], {'spec': [['SPEC.md', 4]], 'tla': [['model/LiftBridge.tla', 1, 'precise']],
                                       'ada': [[road, 1, 'precise']], 'proof': [],
                                       'aunit': [['ada/tests/src/road_tests.adb', 1, 'precise']]})
        self.assertEqual(index['P1'], {'spec': [['SPEC.md', 3]], 'tla': [],
                                       'ada': [[road, 1, 'precise'], [road, 4, 'precise']], 'proof': [], 'aunit': []})
        self.assertEqual(index['D3']['ada'], [[road, 1, 'precise']])
        self.assertEqual(index['S1']['spec'], [['TEST.md', 1]])
        self.assertNotIn('P9', index)  # an id inside a tag's parentheses is a note, not a tag

    def test_a_tag_on_a_package_or_subprogram_is_unit_level_and_any_other_is_precise(self):
        # Q12: classified by what the tag annotates, the next line of code after it.
        ads = 'ada/src/system/road_controller.ads'
        index = self.index_of({
            ads: '--  Implements: P1, P2, P3, P4\npackage Road_Controller is\n'  # 1: package
                  '   --  Implements: T1\n\n   --  more comment\n   function Step\n'  # 3: function
                  '   --  Implements: T2,\n   --  T3\n   procedure Run;\n'  # 7: procedure, tag continued
                  '   --  Implements: T4\n   generic\n   package Fifos is\n'  # 10: generic package
                  '   --  Implements: T5\n   not overriding procedure Tear_Down;\n'  # 13
                  '      --  Implements: T6\n      Event = Revoke =>\n',  # 15: a contract case
            'ada/src/system/road_controller.adb': '--  Implements: T7\npackage body Road_Controller is\n'
                                                  '   --  Implements: T8\n   if Ok then\n',
            'model/LiftBridge.tla': '\\* Implements: T9\nT9_Road ==\n',
        })
        level = {i: [spot[2] for kind in ('ada', 'tla') for spot in index[i][kind]]
                 for i in ('P1', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9')}
        self.assertEqual(level, {'P1': ['unit'], 'T1': ['unit'], 'T2': ['unit'], 'T3': ['unit'], 'T4': ['unit'],
                                 'T5': ['unit'], 'T6': ['precise'], 'T7': ['unit'], 'T8': ['precise'],
                                 'T9': ['precise']})

    def test_a_verifies_tag_in_ada_src_is_a_spark_proof_not_an_aunit_test(self):
        # Q11: a proved contract case verifies its ids; AUnit stays for ada/tests/src/.
        ads, test = 'ada/src/system/span_controller.ads', 'ada/tests/src/span_tests.adb'
        index = self.index_of({
            ads: '   --  Implements: T10\n   function Step\n     with Contract_Cases =>\n'
                  '       (--  Verifies: T10, P1\n        Event = Request =>\n',
            test: '   --  Verifies: T10\n   procedure Test_Request;\n',
        })
        self.assertEqual(index['T10'], {'spec': [], 'tla': [], 'ada': [[ads, 1, 'unit']],
                                        'proof': [[ads, 4, 'precise']], 'aunit': [[test, 1, 'unit']]})
        self.assertEqual(index['P1']['proof'], [[ads, 4, 'precise']])

    def test_the_repository_lists_its_step_cases_as_precise_spark_proofs(self):
        # #234 tagged 38 `Step` cases (35 transition cases and 3 `others`), not the 29 Q11 counted.
        proofs = [spot for entry in capture.id_index(capture.ROOT).values() for spot in entry['proof']]
        specs = {f'ada/src/system/{unit}_controller.ads' for unit in ('road', 'river', 'span')}
        self.assertEqual(len({(path, n) for path, n, _ in proofs}), 38)
        self.assertEqual({(path in specs, level) for path, _, level in proofs}, {(True, 'precise')})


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

    def test_each_scenario_file_its_expected_log_and_test_md_are_copied(self):
        # Q10: the drawer opens the scenario, its expected log and its TEST.md row.
        for name in ('TEST.md', 'scenarios/s10_b.txt', 'scenarios/s10_b.expected.txt',
                     'scenarios/s2_a.txt', 'scenarios/s2_a.expected.txt', 'scenarios/README.md'):
            (self.root / name).parent.mkdir(parents=True, exist_ok=True)
            (self.root / name).write_text(name + '\n', encoding='utf-8')
        paths = capture.scenario_paths(self.root)
        self.assertEqual(paths, ['TEST.md', 'scenarios/s2_a.txt', 'scenarios/s2_a.expected.txt',
                                 'scenarios/s10_b.txt', 'scenarios/s10_b.expected.txt'])
        capture.copy_sources(self.root, paths, self.out)
        for name in paths:
            self.assertEqual((self.out / name).read_text(encoding='utf-8'), name + '\n')

    def test_a_file_no_longer_cited_is_removed(self):
        stale = self.out / 'ada' / 'src' / 'old.adb'
        stale.parent.mkdir(parents=True)
        stale.write_text('--  Implements: P9\n', encoding='utf-8')
        capture.copy_sources(self.root, ['SPEC.md'], self.out)
        self.assertFalse(stale.exists())
        self.assertEqual(sorted(p.relative_to(self.out).as_posix() for p in self.out.rglob('*') if p.is_file()),
                         ['SPEC.md'])


def git_repo(root, files):
    """A git repository at `root` holding `files`, committed; its HEAD's SHA."""
    for args in (['init', '-q'], ['config', 'user.email', 't@t'], ['config', 'user.name', 't']):
        subprocess.run(['git', '-C', str(root), *args], check=True)
    for name, text in files.items():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_text(text, encoding='utf-8')
    (root / '.gitignore').write_text('target/\n', encoding='utf-8')
    subprocess.run(['git', '-C', str(root), 'add', '.'], check=True)
    subprocess.run(['git', '-C', str(root), 'commit', '-qm', 'base'], check=True)
    return subprocess.run(['git', '-C', str(root), 'rev-parse', 'HEAD'], check=True,
                          capture_output=True, text=True).stdout.strip()


def python(code):
    return (sys.executable, '-c', code)


WRITE_LOG = python("import pathlib; p = pathlib.Path('target/scenarios'); p.mkdir(parents=True); "
                   "(p / 's1.actual.txt').write_text('In(Road, SpanOccupied)  # 0 ms\\n')")


class RunLanguage(unittest.TestCase):
    """Q7: one run per implementation, stamped with the commit SHA it ran at, outside
    every tracked file (the target/ folders are build output)."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.sha = git_repo(self.root, {'java/pom.xml': 'x\n', 'scenarios/s1.expected.txt': CROSSING})

    def language(self, *commands):
        return capture.Language('java', 'java', commands, ('JUnit 5 tests',), ())

    def test_a_run_is_stamped_with_the_sha_the_command_and_its_exit_status(self):
        stamp = capture.run_language(self.language(WRITE_LOG), self.root)
        self.assertTrue((self.root / 'java' / 'target' / 'scenarios' / 's1.actual.txt').exists())
        saved = json.loads((self.root / 'java' / 'target' / capture.STAMP).read_text(encoding='utf-8'))
        self.assertEqual(saved, stamp)
        self.assertEqual((stamp['sha'], stamp['exit']), (self.sha, 0))
        self.assertEqual(stamp['command'], capture.command_text(self.language(WRITE_LOG)))
        self.assertLessEqual(stamp['started'], stamp['finished'])
        self.assertEqual(capture.uncommitted(['.'], self.root), '')  # no tracked file changed

    def test_a_failing_command_is_stamped_with_its_exit_status_and_stops_the_rest(self):
        marker = python("open('ran', 'w').close()")
        stamp = capture.run_language(self.language(WRITE_LOG, python('raise SystemExit(3)'), marker), self.root)
        self.assertEqual(stamp['exit'], 3)
        self.assertFalse((self.root / 'java' / 'ran').exists())

    def test_uncommitted_changes_to_the_folder_or_the_shared_scenarios_refuse_the_run(self):
        for path in ('java/pom.xml', 'scenarios/s1.expected.txt'):
            with self.subTest(path=path):
                original = (self.root / path).read_text(encoding='utf-8')
                (self.root / path).write_text('changed\n', encoding='utf-8')
                with self.assertRaisesRegex(capture.CaptureError, 'uncommitted'):
                    capture.run_language(self.language(WRITE_LOG), self.root)
                self.assertFalse((self.root / 'java' / 'target').exists())
                (self.root / path).write_text(original, encoding='utf-8')


class ReadStamps(unittest.TestCase):
    """Q7: one capture at one commit SHA; each folder's logs come from its stamped run."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for lang in capture.LANGUAGES:
            self.stamp(lang.name, 'abc123', 1000.0, 2000.0)
            self.log(lang.name, 's1.actual.txt', 1500.0)

    def stamp(self, name, sha, started, finished):
        (self.root / name / 'target').mkdir(parents=True, exist_ok=True)
        stamp = {'sha': sha, 'command': 'x', 'exit': 0, 'started': started, 'finished': finished}
        (self.root / name / 'target' / capture.STAMP).write_text(json.dumps(stamp), encoding='utf-8')

    def log(self, name, file, mtime):
        path = self.root / name / 'target' / 'scenarios' / file
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(ONTO, encoding='utf-8')
        os.utime(path, (mtime, mtime))

    def test_three_runs_at_one_sha_give_that_sha_and_each_stamp(self):
        sha, stamps = capture.read_stamps(self.root, capture.LANGUAGES)
        self.assertEqual(sha, 'abc123')
        self.assertEqual(sorted(stamps), ['ada', 'java', 'rust'])
        self.assertEqual(stamps['rust']['finished'], 2000.0)

    def test_a_mix_of_commit_shas_is_refused(self):
        self.stamp('rust', 'def456', 1000.0, 2000.0)
        with self.assertRaisesRegex(capture.CaptureError, r'mix of commit SHAs.*abc123.*def456'):
            capture.read_stamps(self.root, capture.LANGUAGES)

    def test_a_language_with_no_stamped_run_is_refused(self):
        (self.root / 'java' / 'target' / capture.STAMP).unlink()
        with self.assertRaisesRegex(capture.CaptureError, r'java.*--run java'):
            capture.read_stamps(self.root, capture.LANGUAGES)

    def test_a_log_written_before_or_after_its_stamped_run_is_refused(self):
        for mtime in (900.0, 2100.0):
            with self.subTest(mtime=mtime):
                self.log('java', 's2.actual.txt', mtime)
                with self.assertRaisesRegex(capture.CaptureError, r'java.*s2\.actual\.txt'):
                    capture.read_stamps(self.root, capture.LANGUAGES)

    def test_a_stamped_run_with_no_actual_log_is_refused(self):
        (self.root / 'ada' / 'target' / 'scenarios' / 's1.actual.txt').unlink()
        with self.assertRaisesRegex(capture.CaptureError, r'ada.*no \*\.actual\.txt'):
            capture.read_stamps(self.root, capture.LANGUAGES)


ADA_RAN = datetime.datetime(2026, 12, 9, 12, tzinfo=datetime.timezone.utc).timestamp()
OTHERS_RAN = datetime.datetime(2026, 12, 10, 12, tzinfo=datetime.timezone.utc).timestamp()


class CaptureAll(unittest.TestCase):
    """Q7, Q23: Ada, Java and Rust captured at one SHA, with the summary table's numbers."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root, self.out = Path(tmp.name) / 'repo', Path(tmp.name) / 'runs'
        files = {'scenarios/s1.expected.txt': CROSSING, 'scenarios/s2.expected.txt': '...\n',
                 'ada/road.adb': '--  Implements: T1\npackage body Road is\nend Road;\n',
                 'java/Road.java': '/** Road. */\nfinal class Road {\n}\n',
                 'rust/road.rs': '//! Road.\npub struct Road;\n#[cfg(test)]\nmod tests {}\n'}
        for name, text in files.items():
            (self.root / name).parent.mkdir(parents=True, exist_ok=True)
            (self.root / name).write_text(text, encoding='utf-8')
        logs = {'ada': {'s1.actual.txt': CROSSED, 's2.actual.txt': ONTO},
                'java': {'s1.actual.txt': CROSSED, 's2.actual.txt': ONTO},
                'rust': {'s1.actual.txt': ONTO, 's2.actual.txt': GREEN_EARLY}}  # s1 unmatched, s2 unsafe
        self.languages = []
        for lang in capture.LANGUAGES:
            path = {'ada': 'ada/road.adb', 'java': 'java/Road.java', 'rust': 'rust/road.rs'}[lang.name]
            self.languages.append(lang._replace(controllers=(path,)))
            ran = ADA_RAN if lang.name == 'ada' else OTHERS_RAN  # a language may run on another day
            folder = self.root / lang.name / 'target'
            (folder / 'scenarios').mkdir(parents=True)
            for name, text in logs[lang.name].items():
                (folder / 'scenarios' / name).write_text(text, encoding='utf-8')
                os.utime(folder / 'scenarios' / name, (ran, ran))
            stamp = {'sha': 'abc123', 'command': capture.command_text(lang), 'exit': 1 if lang.name == 'rust' else 0,
                     'started': ran - 10, 'finished': ran + 10}
            (folder / capture.STAMP).write_text(json.dumps(stamp), encoding='utf-8')

    def read(self, path):
        return json.loads((self.out / path).read_text(encoding='utf-8'))

    def test_each_language_gets_its_folder_ada_staying_where_the_player_reads_it(self):
        (self.out / 'java').mkdir(parents=True)
        (self.out / 'java' / 's9_gone.json').write_text('{}', encoding='utf-8')
        (self.out / 'model.json').write_text('{}', encoding='utf-8')
        (self.out / 'model').mkdir()
        sha, exercised = capture.capture_all(self.root, self.languages, self.out)
        self.assertEqual(sha, 'abc123')
        self.assertEqual(sorted(exercised), ['ada', 'java', 'rust'])
        self.assertEqual([self.read(f'{d}index.json')['implementation'] for d in ('', 'java/', 'rust/')],
                         ['ada', 'java', 'rust'])
        self.assertEqual(self.read('rust/s2.json')['implementation'], 'rust')
        self.assertTrue((self.out / 'rust' / 's2.actual.txt').exists())
        self.assertFalse((self.out / 'java' / 's9_gone.json').exists())  # a stale run does not survive
        self.assertTrue((self.out / 'model.json').exists() and (self.out / 'model').is_dir())  # the model's capture

    def test_the_summary_gives_each_language_its_command_verdict_counts_and_controller_lines(self):
        capture.capture_all(self.root, self.languages, self.out)
        summary = self.read('summary.json')
        self.assertEqual((summary['sha'], summary['date']), ('abc123', '2026-12-10'))  # the newest run's
        ada, java, rust = summary['implementations']
        self.assertEqual(ada, {
            'name': 'ada', 'dir': '', 'date': '2026-12-09',
            'command': {'text': 'alr test', 'exit': 0,
                        'checks': ['GNAT warnings as errors', 'AUnit unit tests', 'per-run scenario processes',
                                   'proves every SPARK unit', 'scenariocheck']},
            'scenarios': {'total': 2, 'tracecheck': 2, 'safetycheck': 2, 'passed': 2}, 'runs': 2,
            'decision_lines': {'total': 2, 'files': [['ada/road.adb', 2]]}})
        self.assertEqual((java['name'], java['dir'], java['command']['text']), ('java', 'java/', 'mvn verify'))
        self.assertEqual(java['decision_lines'], {'total': 2, 'files': [['java/Road.java', 2]]})
        self.assertEqual((rust['dir'], rust['command']['exit']), ('rust/', 1))
        self.assertEqual(rust['scenarios'], {'total': 2, 'tracecheck': 1, 'safetycheck': 1, 'passed': 0})
        self.assertEqual(rust['decision_lines']['total'], 1)  # its inline test module is not counted

    def test_a_mix_of_commit_shas_writes_nothing(self):
        stamp = self.root / 'java' / 'target' / capture.STAMP
        stamp.write_text(stamp.read_text(encoding='utf-8').replace('abc123', 'def456'), encoding='utf-8')
        with self.assertRaises(capture.CaptureError):
            capture.capture_all(self.root, self.languages, self.out)
        self.assertFalse(self.out.exists())

    def test_an_expected_log_with_no_actual_log_in_one_language_writes_nothing(self):
        (self.root / 'rust' / 'target' / 'scenarios' / 's2.actual.txt').unlink()
        with self.assertRaisesRegex(capture.CaptureError, r'rust.*s2'):
            capture.capture_all(self.root, self.languages, self.out)
        self.assertFalse(self.out.exists())

    def test_runs_at_a_sha_other_than_head_write_nothing(self):
        # The id index and the copied sources are read at HEAD: the runs must be too.
        with self.assertRaisesRegex(capture.CaptureError, r'abc123.*HEAD.*def456'):
            capture.capture_all(self.root, self.languages, self.out, head='def456')
        self.assertFalse(self.out.exists())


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
