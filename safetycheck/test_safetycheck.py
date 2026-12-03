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


# Verifies: P1, P2, P3, P7, P9, P12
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
        self.assertEqual(found_at(found), [('P1', 8)])

    def test_barriers_up_before_the_span_is_down(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Span, Motor(Lower))  # 30000 ms\n'
                           'Out(Road, Barriers(Up))  # 31000 ms\n'
                           'In(Span, Down)  # 45000 ms\n')
        self.assertEqual(found_at(found), [('P1', 9)])

    def test_one_violation_while_the_road_stays_open(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Road, Barriers(Up))  # 21000 ms\n'
                           'Out(Road, Light(Green))  # 22000 ms\n'
                           'In(Road, SpanOccupied)  # 23000 ms\n')
        self.assertEqual(found_at(found), [('P1', 8)])

    def test_violated_again_after_the_road_closes(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'Out(Road, Light(Green))  # 21000 ms\n'
                           'Out(Road, Light(Red))  # 60000 ms\n'
                           'Out(Road, Light(Green))  # 100000 ms\n')
        self.assertEqual(found_at(found), [('P1', 8), ('P1', 10)])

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
    def test_span_lowers_on_a_boat(self):
        found = check_text(ROAD_CLOSED + RAISING + RAISED +
                           'In(River, ChannelOccupied)  # 25000 ms\n'
                           'Out(Span, Motor(Lower))  # 30000 ms\n')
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


# Verifies: P7
class P7(unittest.TestCase):
    GIVE_UP_AT = 40000
    GIVE_UP = (ROAD_CLOSED + RAISING + RAISED +
               'Out(River, Signal(Green))  # 20000 ms\n'
               'Out(River, StartTimer(20000))  # 20000 ms\n'
               f'In(River, Timeout)  # {GIVE_UP_AT} ms\n'
               f'Out(River, Signal(Red))  # {GIVE_UP_AT} ms\n'
               f'Out(River, StartTimer({safetycheck.CHANNEL_CLEARANCE}))  # {GIVE_UP_AT} ms\n')  # lines 7 to 12

    def test_river_releases_before_the_channel_clearance_time(self):
        early = self.GIVE_UP_AT + safetycheck.CHANNEL_CLEARANCE - 3000
        found = check_text(self.GIVE_UP + f'In(River, Timeout)  # {early} ms\nOut(River, Release)  # {early} ms\n')
        self.assertEqual(found_at(found), [('P7', 14)])

    def test_river_releases_after_the_channel_clearance_time(self):
        on_time = self.GIVE_UP_AT + safetycheck.CHANNEL_CLEARANCE
        found = check_text(self.GIVE_UP + f'In(River, Timeout)  # {on_time} ms\nOut(River, Release)  # {on_time} ms\n')
        self.assertEqual(found, [])

    def test_boat_seen_during_the_channel_clearance_time(self):
        found = check_text(self.GIVE_UP + f'In(River, ChannelOccupied)  # {self.GIVE_UP_AT + 1000} ms\n'
                           f'In(River, ChannelClear)  # {self.GIVE_UP_AT + 2000} ms\n'
                           f'Out(River, Release)  # {self.GIVE_UP_AT + 2000} ms\n')
        self.assertEqual(found, [])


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
