"""Tests of safetycheck: the expected logs pass, and hand-made logs that break
each safety property of SPEC.md, section 2.2, fail, naming the property and
the line. Run: python3 -m unittest discover safetycheck
"""

import contextlib
import io
import re
import tempfile
import unittest
from pathlib import Path

import safetycheck  # also puts tracecheck/ on the import path
from tracecheck import read_expected

SCENARIOS = Path(__file__).resolve().parent.parent / 'scenarios'
TIMER = re.compile(r'^(?:Out|In)\((\w+), (StartTimer|Timeout)\(?(\d*)\)?\)$')


def timed(expected):
    """An actual log made from one gapless alternative of an expected log: each
    line at the earliest time its `after` bounds allow, and each timer's
    `Timeout` no sooner than its `StartTimer` set it (D15), so that the
    `within` bounds hold too. The times come from the specification, not a
    program."""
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
        if line.label:
            times[line.label] = at
        lines.append(f'{line.text}  # {at} ms')
    return '\n'.join(lines) + '\n'


def check_text(text):
    return safetycheck.check_lines(text.splitlines(), 'log')


def positions(text):
    """The span's position after each message of a log."""
    return [after.span for _, _, after in safetycheck.replay(safetycheck.read_lines(text.splitlines(), 'log'))]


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


def found_at(found):
    return [(v.prop, v.line) for v in found]



# Verifies: P1, P3
class Replay(unittest.TestCase):
    def test_span_at_rest_is_down(self):
        self.assertEqual(safetycheck.Bridge().span, 'down')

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
        triples = list(safetycheck.replay(safetycheck.read_lines((ROAD_CLOSED + RAISING).splitlines(), 'log')))
        self.assertEqual(triples[0][0], safetycheck.Bridge())
        for (_, _, after), (before, _, _) in zip(triples, triples[1:]):
            self.assertEqual(before, after)


# Verifies: P1, P2, P3, P9, P12, P13, P14
class ExpectedLogsPass(unittest.TestCase):
    def test_every_gapless_expected_log_is_safe(self):
        for path in sorted(SCENARIOS.glob('*.expected.txt')):
            for n, alternative in enumerate(read_expected(path), 1):
                if any(line.text == '...' for line in alternative):
                    continue  # a gap hides messages: no whole log to check
                with self.subTest(scenario=path.name, alternative=n):
                    self.assertEqual(check_text(timed(alternative)), [])

    def test_s1_is_checked(self):
        self.assertEqual(check_text(timed(read_expected(SCENARIOS / 's1_main.expected.txt')[0])), [])


# Verifies: P1
class P1(unittest.TestCase):
    def test_span_raised_with_the_road_open(self):
        found = check_text(
            'Out(Span, Motor(Raise))  # 0 ms\n')
        self.assertEqual(found_at(found), [('P1', 1)])

    def test_car_drives_onto_a_moving_span(self):
        found = check_text(ROAD_CLOSED + RAISING + 'In(Road, SpanOccupied)  # 9000 ms\n')
        self.assertEqual(found_at(found), [('P1', 7)])

    def test_road_light_green_while_the_span_is_raised(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Road, Light(Green))  # 21000 ms\n')
        # With barriers down from ROAD_CLOSED, Light(Green) also breaks P14.
        self.assertEqual(found_at(found), [('P1', 8), ('P14', 8)])

    def test_barriers_up_before_the_span_is_down(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'Out(Road, Barriers(Up))  # 31000 ms\n'
                           'In(Span, Down)  # 45000 ms\n')
        self.assertEqual(found_at(found), [('P1', 9)])

    def test_one_violation_while_the_road_stays_open(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Road, Barriers(Up))  # 21000 ms\n'
                           'In(Road, BarriersUp)  # 21500 ms\n'
                           'Out(Road, Light(Green))  # 22000 ms\n'
                           'In(Road, SpanOccupied)  # 23000 ms\n')
        self.assertEqual(found_at(found), [('P1', 8)])

    def test_violated_again_after_the_road_closes(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Road, Light(Green))  # 21000 ms\n'
                           'Out(Road, Light(Red))  # 60000 ms\n'
                           'Out(Road, Light(Green))  # 100000 ms\n')
        # With barriers down from ROAD_CLOSED, each Light(Green) also breaks P14.
        self.assertEqual(found_at(found), [('P1', 8), ('P14', 8), ('P1', 10), ('P14', 10)])

    def test_car_waits_until_the_span_is_down(self):
        found = check_text('In(Road, SpanOccupied)  # 0 ms\n' + ROAD_CLOSED.replace(
                               'Out(Road, Release)', 'In(Road, SpanClear)  # 7000 ms\nOut(Road, Release)')
                           + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\nIn(Span, Down)  # 45000 ms\n'
                           'Out(Road, Barriers(Up))  # 46000 ms\nIn(Road, BarriersUp)  # 50000 ms\n'
                           'Out(Road, Light(Green))  # 50000 ms\n')
        self.assertEqual(found, [])

    # Regression: P1 is checked on the bridge after each message, not only on Motor(Raise) (#71).
    def test_span_raised_unasked_with_the_road_open(self):
        found = check_text('In(Span, Raised)  # 0 ms\nOut(Road, Light(Green))  # 1000 ms\n')
        self.assertEqual(found_at(found), [('P1', 1)])

    # Regression: as above, with the span lowered from rest.
    def test_span_lowered_from_rest_with_the_road_open(self):
        found = check_text('Out(Road, Light(Red))  # 0 ms\nOut(Span, Motor(Lower))  # 1000 ms\n'
                           'Out(Road, Light(Green))  # 2000 ms\n')
        self.assertEqual(found_at(found), [('P1', 2)])


# Verifies: P2
class P2(unittest.TestCase):
    def test_channel_occupied_while_span_down(self):
        found = check_text('In(River, ChannelOccupied)  # 0 ms\n')
        self.assertEqual(found_at(found), [('P2', 1)])

    def test_channel_occupied_while_span_rising(self):
        found = check_text(ROAD_CLOSED + RAISING +
                           'In(River, ChannelOccupied)  # 8000 ms\n')
        self.assertEqual(found_at(found), [('P2', 7)])

    def test_channel_occupied_while_span_lowering(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'In(River, ChannelOccupied)  # 31000 ms\n')
        self.assertEqual(found_at(found), [('P2', 9)])

    def test_span_lowers_on_a_boat(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'Out(Span, Motor(Lower))  # 30000 ms\n')
        self.assertEqual(found_at(found), [('P2', 9)])

    def test_span_down_while_channel_occupied(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'In(Span, Down)  # 26000 ms\n')
        self.assertEqual(found_at(found), [('P2', 9)])

    def test_one_violation_while_the_channel_stays_occupied(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'In(Span, Down)  # 45000 ms\n')
        self.assertEqual(found_at(found), [('P2', 9)])

    def test_span_lowers_once_the_boat_has_left(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'In(River, ChannelClear)  # 35000 ms\n'
                           'Out(Span, Motor(Lower))  # 35000 ms\n')
        self.assertEqual(found, [])


# Verifies: P3
class P3(unittest.TestCase):
    def test_boat_signal_green_before_the_span_is_raised(self):
        found = check_text(ROAD_CLOSED + RAISING + 'Out(River, Signal(Green))  # 8000 ms\n')
        self.assertEqual(found_at(found), [('P3', 7)])

    def test_span_lowers_with_the_boat_signal_green(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'Out(Span, Motor(Lower))  # 30000 ms\n')
        self.assertEqual(found_at(found), [('P3', 9)])

    def test_boat_signal_green_again_after_the_span_lowered(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'Out(River, Signal(Green))  # 31000 ms\n')
        self.assertEqual(found_at(found), [('P3', 9)])

    # Regression: P3 is checked on the bridge after each message, not only on Motor(Lower) (#71).
    def test_span_down_unasked_with_the_boat_signal_green(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(Span, Down)  # 21000 ms\n')
        self.assertEqual(found_at(found), [('P3', 9)])

    # Regression: as above, with a second Motor(Raise).
    def test_span_raised_again_with_the_boat_signal_green(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'Out(Span, Motor(Raise))  # 21000 ms\n')
        self.assertEqual(found_at(found), [('P3', 9)])

    def test_span_reported_raised_again_with_the_boat_signal_green(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(Span, Raised)  # 21000 ms\n')
        self.assertEqual(found, [])

    def test_one_violation_while_the_span_stays_out_of_raised(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'In(Span, Down)  # 45000 ms\n')
        self.assertEqual(found_at(found), [('P3', 9)])

    # Regression: the span's one position is stricter than P3's old window, which closed only on Motor(Lower).
    def test_boat_signal_green_after_a_second_raise(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Raise))  # 21000 ms\n'
                           'Out(River, Signal(Green))  # 22000 ms\n')
        self.assertEqual(found_at(found), [('P3', 9)])

    # Regression: as above, with the span down again and no Motor(Lower).
    def test_boat_signal_green_after_the_span_is_down_unasked(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'In(Span, Down)  # 21000 ms\n'
                           'Out(River, Signal(Green))  # 22000 ms\n')
        self.assertEqual(found_at(found), [('P3', 9)])


# Verifies: P9
class P9(unittest.TestCase):
    def test_road_closes_before_its_minimum_open_time(self):
        early = safetycheck.ROAD_MIN_OPEN - 1000
        found = check_text(f'Out(Road, Light(Green))  # 0 ms\nOut(Road, Light(Red))  # {early} ms\n')
        self.assertEqual(found_at(found), [('P9', 2)])

    def test_road_closes_after_its_minimum_open_time(self):
        on_time = safetycheck.ROAD_MIN_OPEN
        found = check_text(f'Out(Road, Light(Green))  # 0 ms\nOut(Road, Light(Red))  # {on_time} ms\n')
        self.assertEqual(found, [])


# Verifies: P12
class P12(unittest.TestCase):
    def test_road_controller_sends_after_its_alarm(self):
        found = check_text('Out(Road, Alarm)  # 0 ms\nIn(Road, BarriersDown)  # 1000 ms\n'
                           'Out(Road, StopTimer)  # 1000 ms\nOut(Span, Revoke)  # 2000 ms\n')
        self.assertEqual(found_at(found), [('P12', 3)])

    def test_span_controller_sends_after_its_alarm(self):
        # In(Span, Down) at rest, not In(Span, Raised), which would break P1 with the road open.
        found = check_text('Out(Span, Alarm)  # 0 ms\nIn(Span, Down)  # 1000 ms\n'
                           'Out(Span, Granted(River))  # 1000 ms\nOut(Road, Light(Red))  # 2000 ms\n')
        self.assertEqual(found_at(found), [('P12', 3)])


# Verifies: P13
class P13(unittest.TestCase):
    def test_release_before_signal_red(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'Out(River, Signal(Red))  # 25000 ms\n'
                           'In(River, ChannelClear)  # 35000 ms\n'
                           'Out(River, Release)  # 35000 ms\n')
        self.assertEqual(found_at(found), [('P13', 12)])

    def test_signal_red_without_command_after_green(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(River, SignalRed)  # 21000 ms\n'
                           'Out(River, Release)  # 21000 ms\n')
        self.assertEqual(found_at(found), [('P13', 10)])

    def test_second_opening_releases_after_green_without_signal_red(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(River, Timeout)  # 40000 ms\n'
                           'Out(River, Signal(Red))  # 40000 ms\n'
                           'In(River, SignalRed)  # 40000 ms\n'
                           'Out(River, Release)  # 40000 ms\n'
                           'Out(Span, Motor(Lower))  # 40000 ms\n'
                           'In(Span, Down)  # 55000 ms\n'
                           'Out(Road, Barriers(Up))  # 55000 ms\n'
                           'In(Road, BarriersUp)  # 59000 ms\n'
                           'Out(Road, Light(Green))  # 59000 ms\n'
                           'Out(Road, Light(Red))  # 89000 ms\n'
                           'Out(Road, Barriers(Down))  # 89000 ms\n'
                           'In(Road, BarriersDown)  # 93000 ms\n'
                           'Out(Road, Release)  # 93000 ms\n'
                           'Out(Span, Motor(Raise))  # 93000 ms\n'
                           'In(Span, Raised)  # 108000 ms\n'
                           'Out(River, Signal(Green))  # 108000 ms\n'
                           'Out(River, Release)  # 109000 ms\n')
        self.assertEqual(found_at(found), [('P13', 25)])

    def test_duplicate_release_without_signal_red(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(River, Timeout)  # 40000 ms\n'
                           'Out(River, Signal(Red))  # 40000 ms\n'
                           'In(River, SignalRed)  # 40000 ms\n'
                           'Out(River, Release)  # 40000 ms\n'
                           'Out(River, Release)  # 41000 ms\n')
        self.assertEqual(found_at(found), [('P13', 13)])

    def test_second_signal_red_command_unconfirmed_before_release(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'Out(River, Signal(Red))  # 25000 ms\n'
                           'In(River, SignalRed)  # 25000 ms\n'
                           'Out(River, Signal(Red))  # 26000 ms\n'
                           'In(River, ChannelClear)  # 35000 ms\n'
                           'Out(River, Release)  # 35000 ms\n')
        self.assertEqual(found_at(found), [('P13', 14)])

    def test_release_at_start_without_signal_red(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Release)  # 20000 ms\n')
        self.assertEqual(found_at(found), [('P13', 8)])

    def test_boat_crosses_and_releases_after_signal_red(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'Out(River, Signal(Red))  # 25000 ms\n'
                           'In(River, SignalRed)  # 25000 ms\n'
                           'In(River, ChannelClear)  # 35000 ms\n'
                           'Out(River, Release)  # 35000 ms\n')
        self.assertEqual(found, [])

    def test_channel_clear_before_signal_red_releases(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'Out(River, Signal(Red))  # 25000 ms\n'
                           'In(River, ChannelClear)  # 25000 ms\n'
                           'In(River, SignalRed)  # 26000 ms\n'
                           'Out(River, Release)  # 26000 ms\n')
        self.assertEqual(found, [])

    def test_give_up_releases_after_signal_red(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(River, Timeout)  # 40000 ms\n'
                           'Out(River, Signal(Red))  # 40000 ms\n'
                           'In(River, SignalRed)  # 40000 ms\n'
                           'Out(River, Release)  # 40000 ms\n')
        self.assertEqual(found, [])

    def test_give_up_race_boat_passes_then_releases_after_signal_red(self):
        # E1 with T18, T19, T36, T12: the boat passed the signal before Signal(Red) took effect (S3).
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(River, Signal(Green))  # 20000 ms\n'
                           'In(River, Timeout)  # 40000 ms\n'
                           'Out(River, Signal(Red))  # 40000 ms\n'
                           'In(River, ApproachClear)  # 40000 ms\n'
                           'In(River, ChannelOccupied)  # 40000 ms\n'
                           'In(River, SignalRed)  # 40000 ms\n'
                           'In(River, ChannelClear)  # 50000 ms\n'
                           'Out(River, Release)  # 50000 ms\n'
                           'Out(Span, Motor(Lower))  # 50000 ms\n'
                           'In(Span, Down)  # 65000 ms\n')
        self.assertEqual(found, [])

    def test_s3_alternatives_after_s1_opening_are_safe(self):
        # S3's gap filled with S1's opening, up to the boat signal turning green.
        s1 = read_expected(SCENARIOS / 's1_main.expected.txt')[0]
        opening = s1[:[line.text for line in s1].index('Out(River, Signal(Green))')]
        for n, alternative in enumerate(read_expected(SCENARIOS / 's3_give_up_race.expected.txt'), 1):
            with self.subTest(alternative=n):
                self.assertEqual(alternative[0].text, '...')
                self.assertEqual(check_text(timed(opening + alternative[1:])), [])


# Verifies: P14
class P14(unittest.TestCase):
    def test_road_light_green_before_barriers_up(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'In(Span, Down)  # 45000 ms\n'
                           'Out(Road, Barriers(Up))  # 45000 ms\n'
                           'Out(Road, Light(Green))  # 46000 ms\n')
        self.assertEqual(found_at(found), [('P14', 11)])

    def test_barriers_down_while_road_light_green(self):
        found = check_text('Out(Road, Barriers(Down))  # 0 ms\n'
                           'Out(Road, Light(Red))  # 1000 ms\n')
        self.assertEqual(found_at(found), [('P14', 1)])

    def test_barriers_down_while_road_light_green_after_reopen(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'In(Span, Down)  # 45000 ms\n'
                           'Out(Road, Barriers(Up))  # 45000 ms\n'
                           'In(Road, BarriersUp)  # 49000 ms\n'
                           'Out(Road, Light(Green))  # 49000 ms\n'
                           'Out(Road, Barriers(Down))  # 79000 ms\n'
                           'Out(Road, Light(Red))  # 80000 ms\n')
        self.assertEqual(found_at(found), [('P14', 13)])

    def test_road_light_green_while_barriers_still_down(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'In(Span, Down)  # 45000 ms\n'
                           'Out(Road, Light(Green))  # 46000 ms\n')
        self.assertEqual(found_at(found), [('P14', 10)])

    def test_barriers_up_while_road_light_green(self):
        found = check_text('Out(Road, Barriers(Up))  # 0 ms\n')
        self.assertEqual(found_at(found), [('P14', 1)])

    def test_one_violation_while_road_light_stays_green(self):
        found = check_text('Out(Road, Barriers(Down))  # 0 ms\n'
                           'Out(Road, Barriers(Up))  # 1000 ms\n')
        self.assertEqual(found_at(found), [('P14', 1)])

    def test_road_light_green_after_barriers_up(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'In(Span, Down)  # 45000 ms\n'
                           'Out(Road, Barriers(Up))  # 45000 ms\n'
                           'In(Road, BarriersUp)  # 49000 ms\n'
                           'Out(Road, Light(Green))  # 49000 ms\n')
        self.assertEqual(found, [])

    def test_barriers_down_after_road_light_red(self):
        found = check_text('Out(Road, Light(Red))  # 0 ms\n'
                           'Out(Road, Barriers(Down))  # 0 ms\n')
        self.assertEqual(found, [])


# Verifies: D10
class Reading(unittest.TestCase):
    def test_line_not_in_the_message_table(self):
        with self.assertRaisesRegex(ValueError, 'line 2: "Out\\(Span, Motor\\(Rise\\)\\)" is not a message'):
            check_text('Out(Road, Light(Red))  # 0 ms\nOut(Span, Motor(Rise))  # 7000 ms\n')

    def test_received_copy_is_not_in_the_actual_log(self):
        with self.assertRaisesRegex(ValueError, 'line 1: "In\\(Span, Request\\)" is not a message'):
            check_text('In(Span, Request)  # 0 ms\n')

    def test_signal_red_is_accepted_by_read_lines(self):
        entries = safetycheck.read_lines(['In(River, SignalRed)  # 40000 ms'], 'log')
        self.assertEqual(entries, [safetycheck.Entry(1, 40000, 'In', 'River', 'In(River, SignalRed)')])

    def test_exit_codes(self):
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as empty:
            safe, unsafe, bad = (Path(d) / f'{n}.actual.txt' for n in ('safe', 'unsafe', 'bad'))
            safe.write_text(ROAD_CLOSED, encoding='utf-8')
            unsafe.write_text(RAISING, encoding='utf-8')
            bad.write_text('Out(Road, Light(Red))\n', encoding='utf-8')  # no time
            with contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(io.StringIO()) as err:
                self.assertEqual(safetycheck.main([str(safe)]), 0)
                self.assertEqual(safetycheck.main([str(safe), str(unsafe)]), 1)
                self.assertEqual(safetycheck.main([str(bad)]), 2)
                self.assertEqual(safetycheck.main(['--dir', d]), 2)
                self.assertEqual(safetycheck.main(['--dir', empty]), 2)
                self.assertEqual(safetycheck.main(['--dir', str(Path(d) / 'missing')]), 2)
            self.assertIn('FAIL  unsafe.actual.txt', out.getvalue().split('ERROR bad.actual.txt')[-1])
            self.assertIn('P1 broken at line 1', out.getvalue())
            self.assertIn('no *.actual.txt files found', err.getvalue())
            self.assertIn('not a directory', err.getvalue())


if __name__ == '__main__':
    unittest.main()
