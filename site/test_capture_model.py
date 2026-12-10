"""Tests of capture_model: a hand-made cfg, module and TLC output give the
statistics and definition lines the "About the model" page shows (ADR-0015, Q15).
Run: python3 -m unittest discover site
"""

import tempfile
import unittest
from pathlib import Path

import capture
import capture_model

CFG = """SPECIFICATION Spec

CONSTANTS
    MaxCars = 2

INVARIANTS
    TypeOK
    Inv_P1   \\* the span is down for cars

PROPERTIES
    Prop_RoadReopens
"""

TLA = """---- MODULE M ----
TypeOK ==
    x \\in Nat

Inv_P1 == x > 0
Prop_RoadReopens ==
    []<>(x = 1)
====
"""

PASSED = """TLC2 Version 2.19 of 08 August 2024 (rev: 5a47802)
Starting... (2026-12-09 19:37:30)
Progress(41) at 2026-12-09 19:37:31: 14,500 states generated, 3,442 distinct states found, 0 states left on queue.
Model checking completed. No error has been found.
14500 states generated, 3442 distinct states found, 0 states left on queue.
The depth of the complete state graph search is 41.
Finished in 01s at (2026-12-09 19:37:31)
"""

FAILED = """TLC2 Version 2.19 of 08 August 2024 (rev: 5a47802)
Starting... (2026-12-09 19:37:30)
Error: Invariant Inv_P1 is violated.
120 states generated, 80 distinct states found, 3 states left on queue.
The depth of the complete state graph search is 7.
"""


class ParseCfg(unittest.TestCase):
    def test_lists_invariants_and_properties_in_order(self):
        self.assertEqual(capture_model.parse_cfg(CFG),
                         {'invariants': ['TypeOK', 'Inv_P1'], 'properties': ['Prop_RoadReopens']})

    def test_keyword_and_name_on_one_line(self):
        cfg = 'INVARIANT TypeOK\nPROPERTY Prop_A\nINVARIANTS Inv_B Inv_C\n'
        self.assertEqual(capture_model.parse_cfg(cfg),
                         {'invariants': ['TypeOK', 'Inv_B', 'Inv_C'], 'properties': ['Prop_A']})


class DefinitionLines(unittest.TestCase):
    def test_line_of_each_definition(self):
        self.assertEqual(capture_model.definition_lines(TLA, ['TypeOK', 'Inv_P1', 'Prop_RoadReopens']),
                         {'TypeOK': 2, 'Inv_P1': 5, 'Prop_RoadReopens': 6})

    def test_missing_definition_raises(self):
        with self.assertRaises(KeyError):
            capture_model.definition_lines(TLA, ['Inv_P2'])


class ParseTlc(unittest.TestCase):
    def test_passed_run(self):
        self.assertEqual(capture_model.parse_tlc(PASSED),
                         {'version': '2.19', 'date': '2026-12-09', 'passed': True,
                          'generated': 14500, 'distinct': 3442, 'depth': 41})

    def test_failed_run_is_not_passed(self):
        stats = capture_model.parse_tlc(FAILED)
        self.assertFalse(stats['passed'])
        self.assertEqual(stats['distinct'], 80)

    def test_output_without_statistics_raises(self):
        with self.assertRaises(ValueError):
            capture_model.parse_tlc('Error: parse failed\n')


class Snapshot(unittest.TestCase):
    def test_links_each_name_to_its_line_at_the_sha(self):
        snap = capture_model.snapshot(CFG, TLA, PASSED, 'Owner/repo', 'abc123')
        self.assertEqual(snap['distinct'], 3442)
        self.assertEqual(snap['sha'], 'abc123')
        self.assertEqual(snap['invariants'][1], {
            'name': 'Inv_P1', 'line': 5,
            'url': 'https://github.com/Owner/repo/blob/abc123/model/LiftBridge.tla#L5'})
        self.assertEqual([p['name'] for p in snap['properties']], ['Prop_RoadReopens'])


class TlcVersion(unittest.TestCase):
    def test_reads_the_pinned_version(self):
        self.assertEqual(capture_model.tlc_version('env:\n  TLA_VERSION: v1.7.4\n'), 'v1.7.4')

    def test_missing_version_raises(self):
        with self.assertRaises(ValueError):
            capture_model.tlc_version('env: {}\n')


class CitedSources(unittest.TestCase):
    """Source panel, Q8, Q17: the model capture ships the files its links and the
    TLC traces' action links cite: the module and the demo modules (issue #223)."""

    def test_the_model_capture_copies_the_module_and_the_demo_modules_and_removes_stale_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, out = Path(tmp) / 'repo', Path(tmp) / 'runs' / 'model' / 'src'
            (root / 'model' / 'demos').mkdir(parents=True)
            (root / capture_model.MODEL).write_bytes(TLA.encode('utf-8'))
            (root / 'model' / 'demos' / 'Mutant.tla').write_text('---- MODULE Mutant ----\n', encoding='utf-8')
            (root / 'model' / 'demos' / 'Mutant.cfg').write_text('INVARIANT TypeOK\n', encoding='utf-8')
            (out / 'model').mkdir(parents=True)
            (out / 'model' / 'Old.tla').write_text('---- MODULE Old ----\n', encoding='utf-8')
            capture.copy_sources(root, capture_model.sources(root), out)
            self.assertEqual((out / capture_model.MODEL).read_bytes(), TLA.encode('utf-8'))
            self.assertEqual(sorted(p.relative_to(out).as_posix() for p in out.rglob('*') if p.is_file()),
                             [capture_model.MODEL, 'model/demos/Mutant.tla'])


if __name__ == '__main__':
    unittest.main()
