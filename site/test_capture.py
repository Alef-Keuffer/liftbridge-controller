"""Tests of capture: hand-made expected and actual logs, captured into a folder of
runs, give the JSON files the player reads.
Run: python3 -m unittest discover site
"""

import datetime
import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import capture
import capture_run
from test_capture_run import git_repo

CROSSING = 'In(Road, SpanOccupied)\nIn(Road, SpanClear)\n'
CROSSED = 'In(Road, SpanOccupied)  # 0 ms\nIn(Road, SpanClear)  # 5000 ms\n'
# Two alternatives: the car crosses, or it only drives onto the span.
EITHER = 'In(Road, SpanOccupied)\nIn(Road, SpanClear)\nor\nIn(Road, SpanOccupied)\n'
ONTO = 'In(Road, SpanOccupied)  # 0 ms\n'
# Unsafe: the road light turns green while the barriers are not confirmed up (P14).
GREEN_EARLY = 'Out(Road, Barriers(Down))  # 0 ms\nOut(Road, Light(Green))  # 100 ms\n'
LANGUAGE = {language.name: language for language in capture.LANGUAGES}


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
        capture.capture(self.scenarios, self.actuals, self.out, 'abc123', '2026-12-09', LANGUAGE[implementation])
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
        index, lines = capture.capture(self.scenarios, self.actuals, self.out, 'abc123', '2026-12-09', LANGUAGE['ada'])
        self.assertEqual(index, json.loads((self.out / 'index.json').read_text(encoding='utf-8'))['scenarios'])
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
            return capture.code_lines(path, LANGUAGE[language])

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
        self.assertEqual([capture_run.command_text(lang) for lang in capture.LANGUAGES],
                         ['alr test', 'mvn verify', 'cargo test && cargo clippy --all-targets -- -D warnings'])
        for lang in capture.LANGUAGES:
            self.assertIn(f'| `{lang.name}/` | `{capture_run.command_text(lang)}`', section)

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
                self.assertGreater(capture.code_lines(capture.ROOT / path, lang), 50, path)

    def test_run_names_some_languages_all_three_or_refuses_an_unknown_one(self):
        self.assertEqual([lang.name for lang in capture.chosen(['rust', 'java'])], ['java', 'rust'])
        self.assertEqual([lang.name for lang in capture.chosen([])], ['ada', 'java', 'rust'])
        with self.assertRaisesRegex(capture.CaptureError, 'cobol'):
            capture.chosen(['cobol'])


NO_JAVA_OR_RUST = {'java': [], 'junit': [], 'rust': [], 'rust_test': []}  # an id with Ada locations only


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
                                       'aunit': [['ada/tests/src/road_tests.adb', 1, 'precise']], **NO_JAVA_OR_RUST})
        self.assertEqual(index['P1'], {'spec': [['SPEC.md', 3]], 'tla': [],
                                       'ada': [[road, 1, 'precise'], [road, 4, 'precise']], 'proof': [], 'aunit': [], **NO_JAVA_OR_RUST})
        self.assertEqual(index['D3']['ada'], [[road, 1, 'precise']])
        self.assertEqual(index['S1']['spec'], [['TEST.md', 1]])
        self.assertNotIn('P9', index)  # an id inside a tag's parentheses is a note, not a tag

    # Verifies: Site for grading, Q10: a withdrawn id is no id of the specification, so no
    # page lists or counts it (SPEC.md: "P1 to P14, with P7 and P10 withdrawn"; TEST.md:
    # "S4 and S6 withdrawn", "T21 is withdrawn").
    def test_a_withdrawn_id_is_not_indexed_even_where_a_tag_names_it(self):
        index = self.index_of({
            'SPEC.md': '| P6 | safety | never |\n| P7 | — | Withdrawn ([ADR-0011](x.md)). | — |\n'
                       'Its transitions T1 to T8 (T21 is withdrawn: [ADR-0009](y.md)).\n',
            'TEST.md': '| S4 | — | Withdrawn ([ADR-0011](x.md)): covered by S3. | — |\n| S5 | `s5.txt` | a car | J1 |\n',
            'ada/src/system/road_controller.adb': '--  Implements: P6, P7, T21\nbegin\n',
        })
        self.assertEqual(sorted(index), ['P6', 'S5'])

    def test_the_repository_indexes_no_withdrawn_id(self):
        index = capture.id_index(capture.ROOT)
        self.assertEqual([i for i in ('P7', 'P10', 'S4', 'S6', 'T21') if i in index], [])
        self.assertEqual(len([i for i in index if re.fullmatch(r'P\d+', i)]), 12)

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
                                        'proof': [[ads, 4, 'precise']], 'aunit': [[test, 1, 'unit']], **NO_JAVA_OR_RUST})
        self.assertEqual(index['P1']['proof'], [[ads, 4, 'precise']])

    def test_java_line_and_javadoc_tags_index_as_java_code_and_junit_tests(self):
        # Q8: `// Implements:` and javadoc `* <p>Verifies:` tags, continued over ` * ` lines,
        # ranges written "S1–S3", notes in parentheses; a class or method is unit-level.
        road, test = 'java/src/main/java/liftbridge/RoadController.java', 'java/src/test/java/liftbridge/RoadTest.java'
        index = self.index_of({
            road: '/**\n * Road.\n *\n * <p>Implements: J1, P1,\n * T1, T2\n */\npublic final class RoadController {\n'  # 4
                  '    /**\n     * <p>Implements: T3\n     */\n    public static Decision onInput(State s) {\n'  # 9
                  '        // Implements: T4, P14 (E2: P9 is a note)\n        case Idle -> new Decision(\n'  # 12
                  '        // Implements: T5\n        return new Decision(s, List.of());\n',  # 14
            test: '/**\n * <p>Verifies: D8, S1–S3, S5\n */\nclass RoadTest {\n'  # 2
                  '    // Verifies: T1\n    @Test\n    void t1() {\n'  # 5
                  '        // Verifies: AS1\n        RunContext context = new RunContext();\n',  # 8
        })
        self.assertEqual(index['T1']['java'], [[road, 4, 'unit']])
        self.assertEqual(index['T2']['java'], [[road, 4, 'unit']])
        self.assertEqual(index['T3']['java'], [[road, 9, 'unit']])
        self.assertEqual(index['T4']['java'], [[road, 12, 'precise']])
        self.assertEqual(index['T5']['java'], [[road, 14, 'precise']])
        self.assertEqual(index['T1']['junit'], [[test, 5, 'unit']])
        self.assertEqual(index['AS1']['junit'], [[test, 8, 'precise']])
        self.assertEqual([i for i in ('S1', 'S2', 'S3', 'S4', 'S5') if index.get(i, {}).get('junit')],
                         ['S1', 'S2', 'S3', 'S5'])
        self.assertNotIn('P9', index)
        self.assertEqual((index['T1']['ada'], index['T1']['proof'], index['T1']['aunit']), ([], [], []))

    def test_rust_tags_index_as_rust_code_and_rust_tests_in_src_and_tests(self):
        # Q8: a match arm is precise; an item (fn, impl, struct), past its attributes, is unit-level.
        road, bridge = 'rust/src/road_controller.rs', 'rust/tests/bridge_test.rs'
        index = self.index_of({
            road: '// Implements: D14\npub fn run(\n'  # 1
                  '    // Implements: T1, J1\n    (Open, In::SpanOccupied) => {\n'  # 3
                  '    // Implements: T2 (internal, in every state M1 draws it in)\n'  # 5
                  '    (_, In::SpanClear) if self.clear => self.close(),\n'
                  '// Implements: C1\n#[derive(Debug)]\npub struct Road {\n'  # 7
                  '// Implements: D8\nimpl fmt::Display for Entry {\n'  # 10
                  '#[cfg(test)]\nmod tests {\n    // Verifies: T1, T2\n    #[test]\n    fn t1() {\n'  # 14
                  '        // Verifies: P14\n        let mut road = Road::new();\n',  # 17
            bridge: '// Verifies: S1\n#[test]\nfn s1() {\n',
        })
        self.assertEqual(index['D14']['rust'], [[road, 1, 'unit']])
        self.assertEqual(index['T1']['rust'], [[road, 3, 'precise']])
        self.assertEqual(index['T2']['rust'], [[road, 5, 'precise']])
        self.assertNotIn('M1', index)
        self.assertEqual((index['C1']['rust'], index['D8']['rust']), ([[road, 7, 'unit']], [[road, 10, 'unit']]))
        self.assertEqual(index['T1']['rust_test'], [[road, 14, 'unit']])
        self.assertEqual(index['P14']['rust_test'], [[road, 17, 'precise']])
        self.assertEqual(index['S1']['rust_test'], [[bridge, 1, 'unit']])
        self.assertEqual((index['T1']['java'], index['T1']['junit']), ([], []))

    def test_the_repository_places_every_transition_in_java_and_rust_code_and_expands_java_ranges(self):
        index = capture.id_index(capture.ROOT)
        transitions = [i for i, entry in index.items() if i.startswith('T') and entry['spec']]
        self.assertEqual([t for t in transitions if not (index[t]['java'] and index[t]['rust'])], [])
        self.assertTrue(index['S2']['junit'])  # BridgeTest.java's `Verifies: ..., S1–S3, ...`

    def test_the_repository_lists_its_step_cases_as_precise_spark_proofs(self):
        # #234 tagged 38 `Step` cases (35 transition cases and 3 `others`), not the 29 Q11 counted.
        proofs = [spot for entry in capture.id_index(capture.ROOT).values() for spot in entry['proof']]
        specs = {f'ada/src/system/{unit}_controller.ads' for unit in ('road', 'river', 'span')}
        self.assertEqual(len({(path, n) for path, n, _ in proofs}), 38)
        self.assertEqual({(path in specs, level) for path, _, level in proofs}, {(True, 'precise')})


class IdsJson(unittest.TestCase):
    """Q8: ids.json names its kinds, in the popover's order, so the pages need no list of their own."""

    def test_ids_json_lists_each_kind_with_its_label_and_language_then_the_ids_and_lines(self):
        index, lines = {'T1': {'spec': [['SPEC.md', 300]]}}, {'T1': [['s1_main', 's1_main.actual.txt', 1]]}
        document = capture.ids_json('abc123', index, lines)
        self.assertEqual(document['base'], 'https://github.com/Alef-Keuffer/liftbridge-controller/blob/abc123/')
        self.assertEqual([(k['key'], k['label'], k['language']) for k in document['kinds']], [
            ('spec', 'SPEC.md', 'SPEC.md'), ('tla', 'TLA+', 'TLA+'),
            ('ada', 'Ada', 'Ada'), ('proof', 'SPARK proof', 'Ada'), ('aunit', 'AUnit', 'Ada'),
            ('java', 'Java', 'Java'), ('junit', 'JUnit', 'Java'),
            ('rust', 'Rust', 'Rust'), ('rust_test', 'Rust tests', 'Rust')])
        self.assertEqual((document['ids'], document['lines']), (index, lines))

    def test_every_kind_an_id_is_indexed_under_is_a_listed_kind(self):
        keys = [k['key'] for k in capture.ids_json('abc123', {}, {})['kinds']]
        self.assertEqual(list(capture.id_index(capture.ROOT)['T1']), keys)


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
                 'rust/road.rs': '//! Road.\npub struct Road;\n#[cfg(test)]\nmod tests {}\n',
                 # Tags to count (Q23): one tag on two lines counts once; ada/road.adb is outside ada/src/.
                 'ada/src/road.adb': '--  Implements: T1,\n--  T2\n   --  Verifies: T1\n',
                 'ada/tests/src/road_tests.adb': '--  Verifies: T1\n',
                 'java/src/main/java/Road.java': '// Implements: T1\n// Implements: T2\n',
                 'java/src/test/java/RoadTest.java': '/**\n * <p>Verifies: T1, T2\n */\n',
                 'rust/src/road.rs': '// Implements: T1\n#[cfg(test)]\n// Verifies: T1\n// Verifies: T2\n'}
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
            stamp = {'sha': 'abc123', 'command': capture_run.command_text(lang), 'exit': 1 if lang.name == 'rust' else 0,
                     'started': ran - 10, 'finished': ran + 10}
            (folder / capture_run.STAMP).write_text(json.dumps(stamp), encoding='utf-8')

    def read(self, path):
        return json.loads((self.out / path).read_text(encoding='utf-8'))

    def test_each_language_gets_its_folder_ada_staying_where_the_player_reads_it(self):
        (self.out / 'java').mkdir(parents=True)
        (self.out / 'java' / 's9_gone.json').write_text('{}', encoding='utf-8')
        (self.out / 'model.json').write_text('{}', encoding='utf-8')
        (self.out / 'model').mkdir()
        sha, exercised, _ = capture.capture_all(self.root, self.languages, self.out)
        self.assertEqual(sha, 'abc123')
        self.assertEqual(sorted(exercised), ['ada', 'java', 'rust'])
        self.assertEqual([self.read(f'{d}index.json')['implementation'] for d in ('', 'java/', 'rust/')],
                         ['ada', 'java', 'rust'])
        self.assertEqual(self.read('rust/s2.json')['implementation'], 'rust')
        self.assertTrue((self.out / 'rust' / 's2.actual.txt').exists())
        self.assertFalse((self.out / 'java' / 's9_gone.json').exists())  # a stale run does not survive
        self.assertTrue((self.out / 'model.json').exists() and (self.out / 'model').is_dir())  # the model's capture

    def test_the_summary_gives_each_language_its_command_verdict_counts_controller_lines_and_tag_counts(self):
        _, _, summary = capture.capture_all(self.root, self.languages, self.out)
        self.assertEqual(summary, self.read('summary.json'))
        self.assertEqual((summary['sha'], summary['date']), ('abc123', '2026-12-10'))  # the newest run's
        ada, java, rust = summary['implementations']
        self.assertEqual(ada, {
            'name': 'ada', 'dir': '', 'date': '2026-12-09',
            'command': {'text': 'alr test', 'exit': 0,
                        'checks': ['GNAT warnings as errors', 'AUnit unit tests', 'per-run scenario processes',
                                   'proves every SPARK unit', 'scenariocheck']},
            'scenarios': {'total': 2, 'tracecheck': 2, 'safetycheck': 2, 'passed': 2}, 'runs': 2,
            'decision_lines': {'total': 2, 'files': [['ada/road.adb', 2]]},
            'tags': {'implements': 1, 'verifies': 2, 'kinds': {'ada': 1, 'proof': 1, 'aunit': 1}}})
        self.assertEqual(java['tags'], {'implements': 2, 'verifies': 1, 'kinds': {'java': 2, 'junit': 1}})
        self.assertEqual(rust['tags'], {'implements': 1, 'verifies': 2, 'kinds': {'rust': 1, 'rust_test': 2}})
        self.assertEqual((java['name'], java['dir'], java['command']['text']), ('java', 'java/', 'mvn verify'))
        self.assertEqual(java['decision_lines'], {'total': 2, 'files': [['java/Road.java', 2]]})
        self.assertEqual((rust['dir'], rust['command']['exit']), ('rust/', 1))
        self.assertEqual(rust['scenarios'], {'total': 2, 'tracecheck': 1, 'safetycheck': 1, 'passed': 0})
        self.assertEqual(rust['decision_lines']['total'], 1)  # its inline test module is not counted

    def test_a_mix_of_commit_shas_writes_nothing(self):
        stamp = self.root / 'java' / 'target' / capture_run.STAMP
        stamp.write_text(stamp.read_text(encoding='utf-8').replace('abc123', 'def456'), encoding='utf-8')
        with self.assertRaises(capture.CaptureError):
            capture.capture_all(self.root, self.languages, self.out)
        self.assertFalse(self.out.exists())

    def test_an_expected_log_with_no_actual_log_in_one_language_writes_nothing(self):
        (self.root / 'rust' / 'target' / 'scenarios' / 's2.actual.txt').unlink()
        with self.assertRaisesRegex(capture.CaptureError, r'rust.*s2'):
            capture.capture_all(self.root, self.languages, self.out)
        self.assertFalse(self.out.exists())

    def commit(self, message, files=()):
        """Commit `files` ({path: text}) in the repository at self.root; its new HEAD."""
        for name, text in dict(files).items():
            (self.root / name).parent.mkdir(parents=True, exist_ok=True)
            (self.root / name).write_text(text, encoding='utf-8')
        subprocess.run(['git', '-C', str(self.root), 'add', '.'], check=True)
        subprocess.run(['git', '-C', str(self.root), 'commit', '-qm', message], check=True)
        return capture_run.head_sha(self.root)

    def stamp_all(self, sha):
        """Stamp every language's run with `sha`, keeping its times."""
        for lang in self.languages:
            path = self.root / lang.name / 'target' / capture_run.STAMP
            path.write_text(json.dumps({**json.loads(path.read_text(encoding='utf-8')), 'sha': sha}), encoding='utf-8')

    def ran_at_an_older_commit(self, change):
        """Runs stamped at a first commit, then `change` committed on top: the runs' SHA."""
        ran = git_repo(self.root, {'SPEC.md': '| P1 | safety |\n', 'site/capture.py': 'v1\n'})
        self.stamp_all(ran)
        self.commit('later', change)
        return ran

    def test_runs_at_an_older_commit_with_unchanged_inputs_are_captured_at_the_runs_sha(self):
        # Q7: a later commit outside the runs' inputs (a capture change in site/) cannot change their logs.
        ran = self.ran_at_an_older_commit({'site/capture.py': 'v2\n', 'README.md': 'x\n'})
        sha, _, summary = capture.capture_all(self.root, self.languages, self.out, cited=['SPEC.md'])
        self.assertEqual((sha, summary['sha'], self.read('index.json')['sha'], self.read('rust/s1.json')['sha']),
                         (ran, ran, ran, ran))

    def test_runs_at_an_older_commit_with_a_changed_input_write_nothing(self):
        # A run input (an implementation's folder or a shared one) or a cited source changed since the runs.
        for path in ('rust/road.rs', 'scenarios/s1.expected.txt', 'tracecheck/tracecheck.py', 'SPEC.md'):
            with self.subTest(path=path):
                shutil.rmtree(self.root / '.git', ignore_errors=True)
                ran = self.ran_at_an_older_commit({path: 'changed\n'})
                with self.assertRaisesRegex(capture.CaptureError, rf'{ran}.*changed since.*: {path.split("/")[0]}\b'):
                    capture.capture_all(self.root, self.languages, self.out, cited=['SPEC.md'])
                self.assertFalse(self.out.exists())

    def test_an_uncommitted_change_to_a_run_input_writes_nothing(self):
        ran = git_repo(self.root, {})
        self.stamp_all(ran)
        (self.root / 'java' / 'Road.java').write_text('changed\n', encoding='utf-8')
        with self.assertRaisesRegex(capture.CaptureError, r'(?s)uncommitted.*java/Road\.java'):
            capture.capture_all(self.root, self.languages, self.out, cited=[])
        self.assertFalse(self.out.exists())

    def test_runs_at_a_commit_that_is_not_an_ancestor_of_head_write_nothing(self):
        base = git_repo(self.root, {})
        subprocess.run(['git', '-C', str(self.root), 'checkout', '-qb', 'aside'], check=True)
        aside = self.commit('aside', {'site/capture.py': 'aside\n'})
        subprocess.run(['git', '-C', str(self.root), 'checkout', '-q', base], check=True)
        for sha in (aside, 'abc123'):  # a commit off HEAD's history, and no commit at all
            with self.subTest(sha=sha):
                self.stamp_all(sha)
                with self.assertRaisesRegex(capture.CaptureError, rf'{sha}.*not HEAD or an ancestor of it'):
                    capture.capture_all(self.root, self.languages, self.out, cited=[])
                self.assertFalse(self.out.exists())

if __name__ == '__main__':
    unittest.main()
