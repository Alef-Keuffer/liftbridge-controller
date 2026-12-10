"""Tests of tlctrace: TLC's text output for a violated invariant gives the steps
the player's model mode reads.
Run: python3 -m unittest discover site
"""

import json
import unittest
from unittest import mock

import tlctrace

# Trimmed from TLC 2.19's output for model/demos/BrokenBarriers.cfg; the last
# state's long sequence is wrapped the way TLC wraps a value past its line width.
VIOLATED = '''TLC2 Version 2.19 of 08 August 2024 (rev: 5a47802)
Starting... (2026-12-09 19:38:52)
Error: Invariant Inv_Phys_P1 is violated.
Error: The behavior up to this point is:
State 1: <Initial predicate>
/\\ roadCtrl = "Open"
/\\ spanCars = 0
/\\ clear = TRUE
/\\ roadInbox = <<>>

State 2: <BoatArrive line 959, col 5 to line 964, col 60 of module LiftBridge>
/\\ roadCtrl = "Open"
/\\ spanCars = 0
/\\ clear = TRUE
/\\ roadInbox = <<"Revoke">>

State 3: <T3_BrokenRevokeOpen line 16, col 5 to line 31, col 66 of module BrokenBarriers>
/\\ roadCtrl = "Closed"
/\\ spanCars = 2
/\\ clear = FALSE
/\\ roadInbox = << "SpanOccupied",
   "SpanClear" >>

7096 states generated, 1729 distinct states found, 194 states left on queue.
'''


class Parse(unittest.TestCase):
    def test_a_violated_invariant_gives_its_name_and_every_step_in_order(self):
        trace = tlctrace.parse(VIOLATED)
        self.assertEqual(trace['invariant'], 'Inv_Phys_P1')
        self.assertEqual([s['action'] for s in trace['steps']], ['Init', 'BoatArrive', 'T3_BrokenRevokeOpen'])

    def test_values_become_json_strings_numbers_booleans_and_lists(self):
        steps = tlctrace.parse(VIOLATED)['steps']
        self.assertEqual(steps[0]['state'], {'roadCtrl': 'Open', 'spanCars': 0, 'clear': True, 'roadInbox': []})
        self.assertEqual(steps[1]['state']['roadInbox'], ['Revoke'])

    def test_a_value_wrapped_over_lines_is_joined(self):
        last = tlctrace.parse(VIOLATED)['steps'][-1]['state']
        self.assertEqual(last, {'roadCtrl': 'Closed', 'spanCars': 2, 'clear': False,
                                'roadInbox': ['SpanOccupied', 'SpanClear']})

    def test_output_with_no_violated_invariant_is_refused(self):
        with self.assertRaises(ValueError):
            tlctrace.parse('Model checking completed. No error has been found.\n')


# Where the model defines two of the trace's actions; the mutant's own action is
# defined in its demo module, not in the model.
MODEL = '''---- MODULE LiftBridge ----
Init ==
    /\\ roadCtrl = "Open"

BoatArrive ==
    /\\ approachBoats' = approachBoats + 1
====
'''
MUTANT = '''---- MODULE BrokenBarriers ----
EXTENDS LiftBridge

T3_BrokenRevokeOpen ==
    /\\ roadCtrl' = "Closed"
====
'''


class ActionLines(unittest.TestCase):
    """The source drawer in the player's model mode opens each step's action at
    its definition (ADR-0015, source panel amendment; issue #223)."""

    def test_each_action_gets_the_file_and_line_of_its_definition(self):
        modules = [('model/LiftBridge.tla', MODEL), ('model/demos/BrokenBarriers.tla', MUTANT)]
        steps = tlctrace.action_lines(tlctrace.parse(VIOLATED), modules)['steps']
        self.assertEqual([(s['file'], s['line']) for s in steps],
                         [('model/LiftBridge.tla', 2), ('model/LiftBridge.tla', 5),
                          ('model/demos/BrokenBarriers.tla', 4)])

    def test_the_shipped_traces_point_at_each_action_definition_in_the_shipped_sources(self):
        out = tlctrace.ROOT / 'site' / 'runs' / 'model'
        for demo, *_ in tlctrace.DEMOS:
            trace = json.loads((out / f'{demo}.json').read_text(encoding='utf-8'))
            for step in trace['steps']:
                lines = (out / 'src' / step['file']).read_text(encoding='utf-8').splitlines()
                self.assertTrue(lines[step['line'] - 1].startswith(step['action'] + ' =='),
                                f"{demo}: {step['action']} at {step['file']}:{step['line']}")


class Check(unittest.TestCase):
    def test_the_named_invariant_passes(self):
        self.assertEqual(tlctrace.check(VIOLATED, 'Inv_Phys_P1')['invariant'], 'Inv_Phys_P1')

    def test_another_invariant_fails_the_demo(self):
        with self.assertRaises(ValueError):
            tlctrace.check(VIOLATED, 'Trap_NoBoatPasses')


class Unlisted(unittest.TestCase):
    def test_a_cfg_missing_from_demos_is_reported(self):
        names = ['BoatPasses', 'SpanFault', 'BrokenBarriers', 'NewDemo']
        self.assertEqual(tlctrace.unlisted(names), ['NewDemo'])

    def test_the_shipped_demos_are_all_listed(self):
        names = [p.stem for p in (tlctrace.ROOT / 'model' / 'demos').glob('*.cfg')]
        self.assertEqual(tlctrace.unlisted(names), [])


class Main(unittest.TestCase):
    def test_uncommitted_sources_are_refused_before_tlc_runs(self):
        """The traces pin HEAD and ship copies of the model sources, which must be the committed files."""
        with mock.patch('capture.uncommitted', return_value=' M model/LiftBridge.tla') as dirty, \
                mock.patch('tlctrace.run_tlc', side_effect=AssertionError('TLC ran')):
            self.assertEqual(tlctrace.main(['tlctrace.py']), 2)
        dirty.assert_called_once_with(tlctrace.capture_model.sources(tlctrace.ROOT))


if __name__ == '__main__':
    unittest.main()
