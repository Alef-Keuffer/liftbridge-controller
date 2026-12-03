"""Tests of propertycheck: the expected logs pass, timed as early and as late as
they allow, and hand-made logs that break each property of SPEC.md, section
2.2, fail, naming the property and the line; a hand-made log that a property
excuses passes. Run: python3 -m unittest discover propertycheck
"""

import contextlib
import io
import re
import tempfile
import unittest
from pathlib import Path

import propertycheck  # also puts tracecheck/ on the import path
from tracecheck import read_expected

SCENARIOS = Path(__file__).resolve().parent.parent / 'scenarios'
TIMER = re.compile(r'^(?:Out|In)\((\w+), (StartTimer|Timeout)\(?(\d*)\)?\)$')


def timed(expected, late=False):
    """An actual log made from one gapless alternative of an expected log: each
    line at the earliest time its `after` bounds allow, and each timer's
    `Timeout` no sooner than its `StartTimer` set it (D15), so that the
    `within` bounds hold too. With `late`, each line that has a `within` bound
    comes as late as its bounds allow, `SLACK` included (TEST.md, section
    3.4). The times come from the specification, not a program."""
    at, times, timers, lines = 0, {}, {}, []
    for line in expected:
        for after, ms, of in line.bounds:
            if after:
                at = max(at, times[of] + ms)
        m = TIMER.match(line.text)
        if m and m.group(2) == 'StartTimer':
            timers[m.group(1)] = at + int(m.group(3))
        elif m and m.group(2) == 'Timeout':
            at = max(at, timers[m.group(1)])
        ceilings = [times[of] + ms + propertycheck.SLACK for after, ms, of in line.bounds if not after]
        if late and ceilings:
            at = max(at, min(ceilings))
        if line.label:
            times[line.label] = at
        lines.append(f'{line.text}  # {at} ms')
    return '\n'.join(lines) + '\n'


def check_text(text):
    return propertycheck.check_lines(text.splitlines(), 'log')


def positions(text):
    """The span's position after each message of a log."""
    return [after.span for _, _, after in propertycheck.replay(propertycheck.read_lines(text.splitlines(), 'log'))]


def span_after(text):
    """The span's position after the last message of a log."""
    return positions(text)[-1]


# Lines 1 to 5: the road closes as SPEC.md, section 3.2, has it.
ROAD_CLOSED = ('Out(Road, Light(Red))  # 0 ms\n'
               'In(Road, Timeout)  # 3000 ms\n'
               'Out(Road, Barriers(Down))  # 3000 ms\n'
               'In(Road, BarriersDown)  # 7000 ms\n'
               'Out(Road, Release)  # 7000 ms\n')
# Line 6, after ROAD_CLOSED.
RAISING = 'Out(Span, Motor(Raise))  # 7000 ms\n'
# Line 7, after RAISING.
RAISED = 'In(Span, Raised)  # 20000 ms\n'


def log(*lines):
    """A hand-made actual log from (message, ms) pairs."""
    return ''.join(f'{text}  # {ms} ms\n' for text, ms in lines)


def found_at(found, prop):
    """(property, line) of each violation of `prop`: a hand-made log may break other properties too."""
    return [(v.prop, v.line) for v in found if v.prop == prop]



# Verifies: P1, P3
class Replay(unittest.TestCase):
    def test_span_at_rest_is_down(self):
        self.assertEqual(propertycheck.Bridge().span, 'down')

    def test_span_rising_after_the_motor_raises_it(self):
        self.assertEqual(span_after(ROAD_CLOSED + RAISING), 'rising')

    def test_span_raised_once_the_sensor_says_so(self):
        self.assertEqual(span_after(ROAD_CLOSED + RAISING + RAISED), 'raised')

    def test_span_lowering_after_the_motor_lowers_it(self):
        self.assertEqual(span_after(ROAD_CLOSED + RAISING + RAISED +
                                    'Out(Span, Motor(Lower))  # 30000 ms\n'), 'lowering')

    def test_span_down_again_once_the_sensor_says_so(self):
        self.assertEqual(span_after(ROAD_CLOSED + RAISING + RAISED +
                                    'Out(Span, Motor(Lower))  # 30000 ms\nIn(Span, Down)  # 45000 ms\n'), 'down')

    def test_other_messages_leave_the_span_where_it_is(self):
        self.assertEqual(positions(ROAD_CLOSED), ['down'] * 5)

    def test_each_message_starts_from_the_bridge_the_last_one_left(self):
        triples = list(propertycheck.replay(propertycheck.read_lines((ROAD_CLOSED + RAISING).splitlines(), 'log')))
        self.assertEqual(triples[0][0], propertycheck.Bridge())
        for (_, _, after), (before, _, _) in zip(triples, triples[1:]):
            self.assertEqual(before, after)


# Verifies: P1, P2, P3, P4, P5, P6, P7, P8, P9, P11, P12
class ExpectedLogsPass(unittest.TestCase):
    def test_every_gapless_expected_log_passes_timed_early_and_late(self):
        for path in sorted(SCENARIOS.glob('*.expected.txt')):
            for n, alternative in enumerate(read_expected(path), 1):
                if any(line.text == '...' for line in alternative):
                    continue  # a gap hides messages: no whole log to check
                for late in (False, True):
                    with self.subTest(scenario=path.name, alternative=n, late=late):
                        self.assertEqual(check_text(timed(alternative, late)), [])

    def test_late_timing_moves_a_bounded_line_to_its_bound(self):
        s1 = timed(read_expected(SCENARIOS / 's1_main.expected.txt')[0], late=True)
        self.assertIn(f'Out(River, Signal(Green))  # {propertycheck.BOAT_WAIT_LIMIT + propertycheck.SLACK} ms', s1)

    def test_s1_is_checked(self):
        self.assertEqual(check_text(timed(read_expected(SCENARIOS / 's1_main.expected.txt')[0])), [])


# Verifies: P1
class P1(unittest.TestCase):
    def test_span_raised_with_the_road_open(self):
        found = check_text(
            'Out(Span, Motor(Raise))  # 0 ms\n')
        self.assertEqual(found_at(found, 'P1'), [('P1', 1)])

    def test_car_drives_onto_a_moving_span(self):
        found = check_text(ROAD_CLOSED + RAISING + 'In(Road, SpanOccupied)  # 9000 ms\n')
        self.assertEqual(found_at(found, 'P1'), [('P1', 7)])

    def test_road_light_green_while_the_span_is_raised(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Road, Light(Green))  # 21000 ms\n')
        self.assertEqual(found_at(found, 'P1'), [('P1', 8)])

    def test_barriers_up_before_the_span_is_down(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'Out(Road, Barriers(Up))  # 31000 ms\n'
                           'In(Span, Down)  # 45000 ms\n')
        self.assertEqual(found_at(found, 'P1'), [('P1', 9)])

    def test_one_violation_while_the_road_stays_open(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Road, Barriers(Up))  # 21000 ms\n'
                           'Out(Road, Light(Green))  # 22000 ms\n'
                           'In(Road, SpanOccupied)  # 23000 ms\n')
        self.assertEqual(found_at(found, 'P1'), [('P1', 8)])

    def test_violated_again_after_the_road_closes(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Road, Light(Green))  # 21000 ms\n'
                           'Out(Road, Light(Red))  # 60000 ms\n'
                           'Out(Road, Light(Green))  # 100000 ms\n')
        self.assertEqual(found_at(found, 'P1'), [('P1', 8), ('P1', 10)])

    def test_car_waits_until_the_span_is_down(self):
        found = check_text('In(Road, SpanOccupied)  # 0 ms\n' + ROAD_CLOSED.replace(
                               'Out(Road, Release)', 'In(Road, SpanClear)  # 7000 ms\nOut(Road, Release)')
                           + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\nIn(Span, Down)  # 45000 ms\n'
                           'Out(Road, Barriers(Up))  # 46000 ms\nIn(Road, BarriersUp)  # 50000 ms\n'
                           'Out(Road, Light(Green))  # 50000 ms\n')
        self.assertEqual(found_at(found, 'P1'), [])

    # Regression: P1 is checked on the bridge after each message, not only on Motor(Raise) (#71).
    def test_span_raised_unasked_with_the_road_open(self):
        found = check_text('In(Span, Raised)  # 0 ms\nOut(Road, Light(Green))  # 1000 ms\n')
        self.assertEqual(found_at(found, 'P1'), [('P1', 1)])

    # Regression: as above, with the span lowered from rest.
    def test_span_lowered_from_rest_with_the_road_open(self):
        found = check_text('Out(Road, Light(Red))  # 0 ms\nOut(Span, Motor(Lower))  # 1000 ms\n'
                           'Out(Road, Light(Green))  # 2000 ms\n')
        self.assertEqual(found_at(found, 'P1'), [('P1', 2)])


# Verifies: P2
class P2(unittest.TestCase):
    def test_span_lowers_on_a_boat(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'Out(Span, Motor(Lower))  # 30000 ms\n')
        self.assertEqual(found_at(found, 'P2'), [('P2', 9)])

    def test_span_lowers_once_the_boat_has_left(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'In(River, ChannelClear)  # 35000 ms\n'
                           'Out(Span, Motor(Lower))  # 35000 ms\n')
        self.assertEqual(found_at(found, 'P2'), [])


# Verifies: P3
class P3(unittest.TestCase):
    def test_boat_signal_green_before_the_span_is_raised(self):
        found = check_text(ROAD_CLOSED + RAISING + 'Out(River, Signal(Green))  # 8000 ms\n')
        self.assertEqual(found_at(found, 'P3'), [('P3', 7)])

    def test_span_lowers_with_the_boat_signal_green(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'Out(Span, Motor(Lower))  # 30000 ms\n')
        self.assertEqual(found_at(found, 'P3'), [('P3', 9)])

    def test_boat_signal_green_again_after_the_span_lowered(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'Out(River, Signal(Green))  # 31000 ms\n')
        self.assertEqual(found_at(found, 'P3'), [('P3', 9)])

    # Regression: P3 is checked on the bridge after each message, not only on Motor(Lower) (#71).
    def test_span_down_unasked_with_the_boat_signal_green(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(Span, Down)  # 21000 ms\n')
        self.assertEqual(found_at(found, 'P3'), [('P3', 9)])

    # Regression: as above, with a second Motor(Raise).
    def test_span_raised_again_with_the_boat_signal_green(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'Out(Span, Motor(Raise))  # 21000 ms\n')
        self.assertEqual(found_at(found, 'P3'), [('P3', 9)])

    def test_span_reported_raised_again_with_the_boat_signal_green(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(Span, Raised)  # 21000 ms\n')
        self.assertEqual(found_at(found, 'P3'), [])

    def test_one_violation_while_the_span_stays_out_of_raised(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'In(Span, Down)  # 45000 ms\n')
        self.assertEqual(found_at(found, 'P3'), [('P3', 9)])

    # Regression: the span's one position is stricter than P3's old window, which closed only on Motor(Lower).
    def test_boat_signal_green_after_a_second_raise(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Raise))  # 21000 ms\n'
                           'Out(River, Signal(Green))  # 22000 ms\n')
        self.assertEqual(found_at(found, 'P3'), [('P3', 9)])

    # Regression: as above, with the span down again and no Motor(Lower).
    def test_boat_signal_green_after_the_span_is_down_unasked(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'In(Span, Down)  # 21000 ms\n'
                           'Out(River, Signal(Green))  # 22000 ms\n')
        self.assertEqual(found_at(found, 'P3'), [('P3', 9)])


GREEN = 'Out(River, Signal(Green))'
RED = 'Out(River, Signal(Red))'
ROAD_GREEN = 'Out(Road, Light(Green))'
ARRIVES = 'In(River, ApproachOccupied)'
RELEASE = 'Out(River, Release)'
ON, OFF = 'In(Road, SpanOccupied)', 'In(Road, SpanClear)'
ROAD_ALARM, SPAN_ALARM = 'Out(Road, Alarm)', 'Out(Span, Alarm)'
SLACK = propertycheck.SLACK


# Verifies: P4
class P4(unittest.TestCase):
    LIMIT = propertycheck.BOAT_WAIT_LIMIT

    def p4(self, *lines):
        return found_at(check_text(log(*lines)), 'P4')

    def test_green_within_the_limit_and_its_slack(self):
        self.assertEqual(self.p4((ARRIVES, 0), (GREEN, self.LIMIT + SLACK)), [])

    def test_green_too_late(self):
        self.assertEqual(self.p4((ARRIVES, 0), (GREEN, self.LIMIT + SLACK + 1)), [('P4', 1)])

    # Q11: an obligation still open at the end of the log is a violation.
    def test_never_green(self):
        self.assertEqual(self.p4((ARRIVES, 0)), [('P4', 1)])

    def test_no_bound_during_the_minimum_open_time(self):
        self.assertEqual(self.p4((ROAD_GREEN, 0), (ARRIVES, propertycheck.ROAD_MIN_OPEN - 1)), [])

    def test_bound_once_the_road_has_been_open_its_minimum_time(self):
        self.assertEqual(self.p4((ROAD_GREEN, 0), (ARRIVES, propertycheck.ROAD_MIN_OPEN)), [('P4', 2)])

    def test_no_bound_while_the_road_is_closed(self):
        self.assertEqual(self.p4(('Out(Road, Light(Red))', 0), (ARRIVES, 1000)), [])

    # Q12: a car that stays on the span longer than CROSSING_TIME excuses P4.
    def test_car_stays_on_the_span(self):
        stays = propertycheck.CROSSING_TIME + 1
        self.assertEqual(self.p4((ARRIVES, 0), (ON, 1000), (OFF, 1000 + stays), (GREEN, 60000)), [])

    def test_car_never_leaves_the_span(self):
        self.assertEqual(self.p4((ARRIVES, 0), (ON, 1000)), [])

    # As S5: the car was on the span before the boat came.
    def test_car_already_on_the_span_stays(self):
        self.assertEqual(self.p4((ON, 0), (ARRIVES, 5000), (OFF, 40000), (GREEN, 60000)), [])

    def test_car_already_on_the_span_that_leaves_soon_after_is_no_excuse(self):
        self.assertEqual(self.p4((ON, 0), (ARRIVES, 50000), (OFF, 51000)), [('P4', 2)])

    def test_car_that_crosses_in_time_is_no_excuse(self):
        crosses = propertycheck.CROSSING_TIME
        self.assertEqual(self.p4((ARRIVES, 0), (ON, 1000), (OFF, 1000 + crosses), (GREEN, 40000)), [('P4', 1)])

    def test_car_that_comes_after_the_deadline_is_no_excuse(self):
        self.assertEqual(self.p4((ARRIVES, 0), (ON, self.LIMIT + 1)), [('P4', 1)])

    # Q13: an alarm before the green excuses P4.
    def test_fault_before_the_green(self):
        self.assertEqual(self.p4((ARRIVES, 0), (ROAD_ALARM, 8000)), [])

    def test_fault_after_a_late_green_is_no_excuse(self):
        self.assertEqual(self.p4((ARRIVES, 0), (GREEN, 40000), (SPAN_ALARM, 41000)), [('P4', 1)])


# Verifies: P5
class P5(unittest.TestCase):
    LIMIT = propertycheck.ROAD_REOPEN_LIMIT
    LEFT = 'In(River, ChannelClear)'

    def p5(self, *lines):
        return found_at(check_text(log(*lines)), 'P5')

    def test_road_open_within_the_limit_and_its_slack(self):
        self.assertEqual(self.p5((self.LEFT, 0), (ROAD_GREEN, self.LIMIT + SLACK)), [])

    def test_road_open_too_late(self):
        self.assertEqual(self.p5((self.LEFT, 0), (ROAD_GREEN, self.LIMIT + SLACK + 1)), [('P5', 1)])

    def test_road_never_open(self):
        self.assertEqual(self.p5((self.LEFT, 0)), [('P5', 1)])

    def test_fault_before_the_road_opens(self):
        self.assertEqual(self.p5((self.LEFT, 0), (SPAN_ALARM, 20000)), [])


# Verifies: P6
class P6(unittest.TestCase):
    GIVE_UP = propertycheck.BOAT_GIVE_UP
    REOPEN = propertycheck.GIVE_UP_REOPEN_LIMIT
    # Lines 1 to 3: the give-up, the boat signal red at 20000 ms.
    GAVE_UP = ((GREEN, 0), ('In(River, Timeout)', 20000), (RED, 20000))

    def p6(self, *lines):
        return found_at(check_text(log(*lines)), 'P6')

    def test_red_within_the_give_up_time_and_its_slack(self):
        self.assertEqual(self.p6((GREEN, 0), (RED, self.GIVE_UP + SLACK)), [])

    def test_red_too_late(self):
        self.assertEqual(self.p6((GREEN, 0), (RED, self.GIVE_UP + SLACK + 1)), [('P6', 1)])

    def test_never_red(self):
        self.assertEqual(self.p6((GREEN, 0)), [('P6', 1)])

    def test_road_open_within_the_limit_after_the_give_up(self):
        self.assertEqual(self.p6(*self.GAVE_UP, (ROAD_GREEN, 20000 + self.REOPEN + SLACK)), [])

    def test_road_open_too_late_after_the_give_up(self):
        self.assertEqual(self.p6(*self.GAVE_UP, (ROAD_GREEN, 20000 + self.REOPEN + SLACK + 1)), [('P6', 3)])

    def test_road_never_open_after_the_give_up(self):
        self.assertEqual(self.p6(*self.GAVE_UP), [('P6', 3)])

    def test_boat_enters_during_the_channel_clearance_time(self):
        self.assertEqual(self.p6(*self.GAVE_UP, ('In(River, ChannelOccupied)', 23000)), [])

    def test_boat_seen_after_the_river_gave_the_span_back_is_no_excuse(self):
        self.assertEqual(self.p6(*self.GAVE_UP, (RELEASE, 25000), ('In(River, ChannelOccupied)', 26000)),
                         [('P6', 3)])

    def test_fault_before_the_road_opens(self):
        self.assertEqual(self.p6(*self.GAVE_UP, (SPAN_ALARM, 45000)), [])

    def test_red_as_a_boat_enters_is_not_a_give_up(self):
        self.assertEqual(self.p6((GREEN, 0), ('In(River, ChannelOccupied)', 5000), (RED, 5000)), [])


# Verifies: P8
class P8(unittest.TestCase):
    LIMIT = propertycheck.NEXT_BOAT_LIMIT
    MIN_OPEN = propertycheck.ROAD_MIN_OPEN

    def p8(self, *lines):
        return found_at(check_text(log(*lines)), 'P8')

    def test_waiting_boat_served_within_the_limit_and_its_slack(self):
        self.assertEqual(self.p8((ARRIVES, 0), (RELEASE, 10000), (GREEN, 10000 + self.LIMIT + SLACK)), [])

    def test_waiting_boat_served_too_late(self):
        self.assertEqual(self.p8((ARRIVES, 0), (RELEASE, 10000), (GREEN, 10000 + self.LIMIT + SLACK + 1)),
                         [('P8', 2)])

    def test_waiting_boat_never_served(self):
        self.assertEqual(self.p8((ARRIVES, 0), (RELEASE, 10000)), [('P8', 2)])

    def test_boat_arrives_before_the_minimum_open_time_ends(self):
        self.assertEqual(self.p8((RELEASE, 0), (ROAD_GREEN, 25000), (ARRIVES, 25000 + self.MIN_OPEN - 1)),
                         [('P8', 1)])

    def test_boat_arrives_once_the_minimum_open_time_has_ended(self):
        self.assertEqual(self.p8((RELEASE, 0), (ROAD_GREEN, 25000), (ARRIVES, 25000 + self.MIN_OPEN)), [])

    def test_no_boat_waits(self):
        self.assertEqual(self.p8((ARRIVES, 0), ('In(River, ApproachClear)', 5000), (RELEASE, 10000)), [])

    def test_car_stays_on_the_span(self):
        stays = propertycheck.CROSSING_TIME + 1
        self.assertEqual(self.p8((ARRIVES, 0), (RELEASE, 10000), (ON, 40000), (OFF, 40000 + stays)), [])

    def test_fault_before_the_green(self):
        self.assertEqual(self.p8((ARRIVES, 0), (RELEASE, 10000), (ROAD_ALARM, 40000)), [])

    # As S13: the fault came before the boat.
    def test_fault_before_the_boat(self):
        self.assertEqual(self.p8((RELEASE, 0), (ROAD_ALARM, 25000), (ARRIVES, 30000)), [])


# Verifies: P11
class P11(unittest.TestCase):
    BARRIER = propertycheck.BARRIER_TIME
    SPAN = propertycheck.SPAN_TIME

    def p11(self, *lines):
        return found_at(check_text(log(*lines)), 'P11')

    def test_movement_confirmed_in_time(self):
        self.assertEqual(self.p11(('Out(Road, Barriers(Down))', 0), ('In(Road, BarriersDown)', self.BARRIER)), [])

    def test_alarm_at_the_timeout(self):
        self.assertEqual(self.p11(('Out(Span, Motor(Raise))', 0), (SPAN_ALARM, self.SPAN)), [])

    def test_alarm_within_the_slack(self):
        self.assertEqual(self.p11(('Out(Road, Barriers(Down))', 0), (ROAD_ALARM, self.BARRIER + SLACK)), [])

    def test_alarm_too_late(self):
        self.assertEqual(self.p11(('Out(Road, Barriers(Down))', 0), (ROAD_ALARM, self.BARRIER + SLACK + 1)),
                         [('P11', 1), ('P11', 2)])

    def test_alarm_too_early(self):
        self.assertEqual(self.p11(('Out(Road, Barriers(Down))', 0), (ROAD_ALARM, self.BARRIER - 1)),
                         [('P11', 1), ('P11', 2)])

    # Q11: an alarm still due at the end of the log is a violation.
    def test_no_alarm(self):
        self.assertEqual(self.p11(('Out(Span, Motor(Lower))', 0)), [('P11', 1)])

    def test_alarm_for_a_movement_confirmed_in_time(self):
        self.assertEqual(self.p11(('Out(Span, Motor(Lower))', 0), ('In(Span, Down)', 15000), (SPAN_ALARM, self.SPAN)),
                         [('P11', 3)])

    def test_alarm_with_no_movement(self):
        self.assertEqual(self.p11((ROAD_ALARM, 0)), [('P11', 1)])

    def test_alarm_from_the_other_controller(self):
        self.assertEqual(self.p11(('Out(Road, Barriers(Up))', 0), (SPAN_ALARM, self.BARRIER)),
                         [('P11', 1), ('P11', 2)])

    def test_confirmation_within_the_slack_and_no_alarm(self):
        self.assertEqual(self.p11(('Out(Road, Barriers(Up))', 0), ('In(Road, BarriersUp)', self.BARRIER + SLACK)), [])

    def test_confirmation_within_the_slack_after_the_alarm(self):
        self.assertEqual(self.p11(('Out(Road, Barriers(Up))', 0), (ROAD_ALARM, self.BARRIER),
                                  ('In(Road, BarriersUp)', self.BARRIER + SLACK)), [])

    def test_confirmation_after_the_alarm_is_ignored(self):
        self.assertEqual(self.p11(('Out(Road, Barriers(Up))', 0), (ROAD_ALARM, self.BARRIER),
                                  ('In(Road, BarriersUp)', 6000)), [])


# Verifies: P7
class P7(unittest.TestCase):
    GIVE_UP_AT = 40000
    GIVE_UP = (ROAD_CLOSED + RAISING + RAISED +
               'Out(River, Signal(Green))  # 20000 ms\n'
               'Out(River, StartTimer(20000))  # 20000 ms\n'
               f'In(River, Timeout)  # {GIVE_UP_AT} ms\n'
               f'Out(River, Signal(Red))  # {GIVE_UP_AT} ms\n'
               f'Out(River, StartTimer({propertycheck.CHANNEL_CLEARANCE}))  # {GIVE_UP_AT} ms\n')  # lines 7 to 12

    def test_river_releases_before_the_channel_clearance_time(self):
        early = self.GIVE_UP_AT + propertycheck.CHANNEL_CLEARANCE - 3000
        found = check_text(self.GIVE_UP + f'In(River, Timeout)  # {early} ms\nOut(River, Release)  # {early} ms\n')
        self.assertEqual(found_at(found, 'P7'), [('P7', 14)])

    def test_river_releases_after_the_channel_clearance_time(self):
        on_time = self.GIVE_UP_AT + propertycheck.CHANNEL_CLEARANCE
        found = check_text(self.GIVE_UP + f'In(River, Timeout)  # {on_time} ms\nOut(River, Release)  # {on_time} ms\n')
        self.assertEqual(found_at(found, 'P7'), [])

    def test_boat_seen_during_the_channel_clearance_time(self):
        found = check_text(self.GIVE_UP + f'In(River, ChannelOccupied)  # {self.GIVE_UP_AT + 1000} ms\n'
                           f'In(River, ChannelClear)  # {self.GIVE_UP_AT + 2000} ms\n'
                           f'Out(River, Release)  # {self.GIVE_UP_AT + 2000} ms\n')
        self.assertEqual(found_at(found, 'P7'), [])


# Verifies: P9
class P9(unittest.TestCase):
    def test_road_closes_before_its_minimum_open_time(self):
        early = propertycheck.ROAD_MIN_OPEN - 1000
        found = check_text(f'Out(Road, Light(Green))  # 0 ms\nOut(Road, Light(Red))  # {early} ms\n')
        self.assertEqual(found_at(found, 'P9'), [('P9', 2)])

    def test_road_closes_after_its_minimum_open_time(self):
        on_time = propertycheck.ROAD_MIN_OPEN
        found = check_text(f'Out(Road, Light(Green))  # 0 ms\nOut(Road, Light(Red))  # {on_time} ms\n')
        self.assertEqual(found_at(found, 'P9'), [])


# Verifies: P12
class P12(unittest.TestCase):
    def test_road_controller_sends_after_its_alarm(self):
        found = check_text('Out(Road, Alarm)  # 0 ms\nIn(Road, BarriersDown)  # 1000 ms\n'
                           'Out(Road, StopTimer)  # 1000 ms\nOut(Span, Revoke)  # 2000 ms\n')
        self.assertEqual(found_at(found, 'P12'), [('P12', 3)])

    def test_span_controller_sends_after_its_alarm(self):
        # In(Span, Down) at rest, not In(Span, Raised), which would break P1 with the road open.
        found = check_text('Out(Span, Alarm)  # 0 ms\nIn(Span, Down)  # 1000 ms\n'
                           'Out(Span, Granted(River))  # 1000 ms\nOut(Road, Light(Red))  # 2000 ms\n')
        self.assertEqual(found_at(found, 'P12'), [('P12', 3)])


# Verifies: D10
class Reading(unittest.TestCase):
    def test_line_not_in_the_message_table(self):
        with self.assertRaisesRegex(ValueError, 'line 2: "Out\\(Span, Motor\\(Rise\\)\\)" is not a message'):
            check_text('Out(Road, Light(Red))  # 0 ms\nOut(Span, Motor(Rise))  # 7000 ms\n')

    def test_received_copy_is_not_in_the_actual_log(self):
        with self.assertRaisesRegex(ValueError, 'line 1: "In\\(Span, Request\\)" is not a message'):
            check_text('In(Span, Request)  # 0 ms\n')

    def test_exit_codes(self):
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as empty:
            safe, unsafe, bad = (Path(d) / f'{n}.actual.txt' for n in ('safe', 'unsafe', 'bad'))
            safe.write_text(ROAD_CLOSED, encoding='utf-8')
            unsafe.write_text(RAISING, encoding='utf-8')
            bad.write_text('Out(Road, Light(Red))\n', encoding='utf-8')  # no time
            with contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(io.StringIO()) as err:
                self.assertEqual(propertycheck.main([str(safe)]), 0)
                self.assertEqual(propertycheck.main([str(safe), str(unsafe)]), 1)
                self.assertEqual(propertycheck.main([str(bad)]), 2)
                self.assertEqual(propertycheck.main(['--dir', d]), 2)
                self.assertEqual(propertycheck.main(['--dir', empty]), 2)
                self.assertEqual(propertycheck.main(['--dir', str(Path(d) / 'missing')]), 2)
            self.assertIn('FAIL  unsafe.actual.txt', out.getvalue().split('ERROR bad.actual.txt')[-1])
            self.assertIn('P1 broken at line 1', out.getvalue())
            self.assertIn('no *.actual.txt files found', err.getvalue())
            self.assertIn('not a directory', err.getvalue())


if __name__ == '__main__':
    unittest.main()
