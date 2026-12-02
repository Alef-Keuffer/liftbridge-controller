#!/usr/bin/env python3
"""safetycheck: checks an actual log, whole, against the safety properties.

    python safetycheck.py ACTUAL...
    python safetycheck.py --dir ACTUALS

The first form checks the given logs; the second checks every `*.actual.txt`
in ACTUALS. Each violation is reported with its property (SPEC.md, section
2.2) and its line. The exit code is 0 if every log is safe, 1 if one is not,
and 2 if a file cannot be read or holds a line that is not a message of
SPEC.md's table. The log is in tracecheck's actual-log format
(tracecheck/README.md, in the folder next to this one). Only the Python
standard library is used.
"""
# Implements: D10

import re
import sys
from pathlib import Path

# tracecheck/ is copied unchanged from the airlock, so it is imported from its sibling folder.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'tracecheck'))
from tracecheck import TIME  # noqa: E402

# SPEC.md, section 2.2: the required times the safety properties name, in ms.
CLEARANCE_TIME = 3000
CHANNEL_CLEARANCE = 5000
ROAD_MIN_OPEN = 30000

# Every log line of SPEC.md, section 3.1, table of the messages. A message between two
# controllers keeps only its sent copy in the actual log, so received copies are not here.
MESSAGES = {
    'In(Road, SpanOccupied)', 'In(Road, SpanClear)', 'In(Road, BarriersDown)', 'In(Road, BarriersUp)',
    'Out(Road, Light(Red))', 'Out(Road, Light(Green))', 'Out(Road, Barriers(Down))', 'Out(Road, Barriers(Up))',
    'Out(Road, Alarm)', 'In(River, ApproachOccupied)', 'In(River, ApproachClear)',
    'In(River, ChannelOccupied)', 'In(River, ChannelClear)', 'Out(River, Signal(Green))',
    'Out(River, Signal(Red))', 'Out(Span, Motor(Raise))', 'Out(Span, Motor(Lower))', 'In(Span, Raised)',
    'In(Span, Down)', 'Out(Span, Alarm)', 'Out(River, Request)', 'Out(Span, Revoke)',
    'Out(Road, Release)', 'Out(River, Release)', 'Out(Span, Granted(River))', 'Out(Span, Granted(Road))',
    'Out(Road, StopTimer)', 'Out(River, StopTimer)', 'Out(Span, StopTimer)',
    'In(Road, Timeout)', 'In(River, Timeout)', 'In(Span, Timeout)',
}
START_TIMER = re.compile(r'^Out\((Road|River|Span), StartTimer\(\d+\)\)$')


class Violation:
    def __init__(self, prop, line, why):
        self.prop, self.line, self.why = prop, line, why

    def __repr__(self):
        return f'{self.prop} broken at line {self.line}: {self.why}'


def read_log(path):
    """(line number, time in ms, message) for each message of an actual log."""
    log = []
    for number, raw in enumerate(Path(path).read_text(encoding='utf-8').splitlines(), 1):
        text, _, comment = raw.partition('#')
        text = ' '.join(text.split())
        if not text:
            continue
        m = TIME.search('#' + comment)
        if not m:
            raise ValueError(f'{path}, line {number}: no time ("# <ms> ms") after "{text}"')
        if text not in MESSAGES and not START_TIMER.match(text):
            raise ValueError(f'{path}, line {number}: "{text}" is not a message of SPEC.md, section 3.1')
        log.append((number, int(m.group(1)), text))
    return log


def check(path):
    """Every violation of a safety property in the actual log at `path`, in order."""
    found = []
    # At rest (SPEC.md, section 1): the span down, the road open, the boat signal red.
    light_red = barriers_down = span_occupied = channel_occupied = False
    span_not_down = False  # from Motor(Raise) to the next In(Span, Down)
    road_safe_before = True
    span_raised = signal_green = False
    last_river = give_up_red = last_green = last_red = None
    faulted = set()
    for number, ms, msg in read_log(path):
        if msg == 'Out(Road, Light(Red))':
            light_red = True
        elif msg == 'Out(Road, Light(Green))':
            light_red = False
        elif msg == 'In(Road, BarriersDown)':
            barriers_down = True
        elif msg == 'Out(Road, Barriers(Up))':
            barriers_down = False
        elif msg == 'In(Road, SpanOccupied)':
            span_occupied = True
        elif msg == 'In(Road, SpanClear)':
            span_occupied = False
        elif msg == 'In(Span, Down)':
            span_not_down = False

        # Implements: P1
        road_safe = light_red and barriers_down and not span_occupied
        if msg == 'Out(Span, Motor(Raise))':
            span_not_down = True
            if not road_safe:
                found.append(Violation('P1', number, 'the span rises while the road is not closed or the span is not clear'))
        elif span_not_down and road_safe_before and not road_safe:
            found.append(Violation('P1', number, 'the road is no longer closed, or the span not clear, while the span is not down'))
        road_safe_before = road_safe

        # Implements: P2
        if msg == 'In(River, ChannelOccupied)':
            channel_occupied = True
        elif msg == 'In(River, ChannelClear)':
            channel_occupied = False
        elif msg == 'Out(Span, Motor(Lower))' and channel_occupied:
            found.append(Violation('P2', number, 'the span lowers while a boat is in the channel'))

        # Implements: P3
        if msg == 'In(Span, Raised)':
            span_raised = True
        elif msg == 'Out(River, Signal(Green))':
            signal_green = True
            if not span_raised:
                found.append(Violation('P3', number, 'the boat signal turns green while the span is not raised'))
        elif msg == 'Out(River, Signal(Red))':
            signal_green = False
        elif msg == 'Out(Span, Motor(Lower))':
            span_raised = False
            if signal_green:
                found.append(Violation('P3', number, 'the span lowers while the boat signal is green'))

        # Implements: P7
        if msg == 'Out(River, Signal(Red))' and last_river == 'In(River, Timeout)':
            give_up_red = ms  # the boat signal turns red on the give-up timer
        elif msg == 'In(River, ChannelOccupied)':
            give_up_red = None
        elif msg == 'Out(River, Release)' and give_up_red is not None:
            if ms - give_up_red < CHANNEL_CLEARANCE:
                found.append(Violation('P7', number, f'the river gives the span back {ms - give_up_red} ms after '
                                       f'the give-up, before CHANNEL_CLEARANCE = {CHANNEL_CLEARANCE} ms'))
            give_up_red = None
        if msg.startswith(('In(River,', 'Out(River,')):
            last_river = msg

        # Implements: P9, P10
        if msg == 'Out(Road, Light(Green))':
            last_green = ms
        elif msg == 'Out(Road, Light(Red))':
            if last_green is not None and ms - last_green < ROAD_MIN_OPEN:
                found.append(Violation('P9', number, f'the road closes {ms - last_green} ms after it opened, '
                                       f'before ROAD_MIN_OPEN = {ROAD_MIN_OPEN} ms'))
            last_red = ms
        elif msg == 'Out(Road, Release)':
            if last_red is not None and ms - last_red < CLEARANCE_TIME:
                found.append(Violation('P10', number, f'the road gives the span back {ms - last_red} ms after the '
                                       f'road light turned red, before CLEARANCE_TIME = {CLEARANCE_TIME} ms'))

        # Implements: P12
        sender = msg[len('Out('):msg.index(',')] if msg.startswith('Out(') else None
        if sender in faulted:
            found.append(Violation('P12', number, f'the {sender.lower()} controller sends after its alarm'))
        if msg in ('Out(Road, Alarm)', 'Out(Span, Alarm)'):
            faulted.add(sender)
    return found


def main(argv):
    args = list(argv)
    if len(args) == 2 and args[0] == '--dir':
        paths = sorted(Path(args[1]).glob('*.actual.txt'))
    elif args and '--dir' not in args:
        paths = [Path(a) for a in args]
    else:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    failed, unreadable = 0, False
    for path in paths:
        try:
            found = check(path)
        except (OSError, ValueError) as e:
            print(f'ERROR {path.name}: {e}')
            unreadable = True
            continue
        if found:
            failed += 1
            print(f'FAIL  {path.name}')
            for v in found:
                print(f'      {v}')
        else:
            print(f'ok    {path.name}')
    return 2 if unreadable else 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
