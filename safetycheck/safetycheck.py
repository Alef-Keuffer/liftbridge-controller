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
from typing import NamedTuple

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
MESSAGE_HEAD = re.compile(r'^(In|Out)\((Road|River|Span), ')


class Entry(NamedTuple):
    line: int
    ms: int
    direction: str
    component: str
    text: str


class Violation:
    def __init__(self, prop, line, why):
        self.prop, self.line, self.why = prop, line, why

    def __repr__(self):
        return f'{self.prop} broken at line {self.line}: {self.why}'


def read_log(path):
    """Parsed entries for each message of an actual log."""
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
        head = MESSAGE_HEAD.match(text)
        log.append(Entry(number, int(m.group(1)), head.group(1), head.group(2), text))
    return log


# Implements: P1
def _check_p1(entries):
    found = []
    # At rest (SPEC.md, section 1): the span down, the road open.
    light_red = barriers_down = span_occupied = span_not_down = False
    for e in entries:
        if e.text == 'Out(Road, Light(Red))':
            light_red = True
        elif e.text == 'Out(Road, Light(Green))':
            light_red = False
        elif e.text == 'In(Road, BarriersDown)':
            barriers_down = True
        elif e.text == 'Out(Road, Barriers(Up))':
            barriers_down = False
        elif e.text == 'In(Road, SpanOccupied)':
            span_occupied = True
        elif e.text == 'In(Road, SpanClear)':
            span_occupied = False
        elif e.text == 'In(Span, Down)':
            span_not_down = False

        if e.text == 'Out(Span, Motor(Raise))':
            span_not_down = True
            if not (light_red and barriers_down and not span_occupied):
                found.append(Violation('P1', e.line, 'the span rises while the road is not closed or the span is not clear'))
        elif span_not_down and e.text in ('Out(Road, Light(Green))', 'Out(Road, Barriers(Up))', 'In(Road, SpanOccupied)'):
            found.append(Violation('P1', e.line, 'the road is no longer closed, or the span not clear, while the span is not down'))
    return found


# Implements: P2
def _check_p2(entries):
    found = []
    channel_occupied = False
    for e in entries:
        if e.text == 'In(River, ChannelOccupied)':
            channel_occupied = True
        elif e.text == 'In(River, ChannelClear)':
            channel_occupied = False
        elif e.text == 'Out(Span, Motor(Lower))' and channel_occupied:
            found.append(Violation('P2', e.line, 'the span lowers while a boat is in the channel'))
    return found


# Implements: P3
def _check_p3(entries):
    found = []
    span_raised = signal_green = False
    for e in entries:
        if e.text == 'In(Span, Raised)':
            span_raised = True
        elif e.text == 'Out(River, Signal(Green))':
            signal_green = True
            if not span_raised:
                found.append(Violation('P3', e.line, 'the boat signal turns green while the span is not raised'))
        elif e.text == 'Out(River, Signal(Red))':
            signal_green = False
        elif e.text == 'Out(Span, Motor(Lower))':
            span_raised = False
            if signal_green:
                found.append(Violation('P3', e.line, 'the span lowers while the boat signal is green'))
    return found


# Implements: P7
def _check_p7(entries):
    found = []
    last_river = give_up_red = None
    for e in entries:
        if e.text == 'Out(River, Signal(Red))' and last_river == 'In(River, Timeout)':
            give_up_red = e.ms  # the boat signal turns red on the give-up timer
        elif e.text == 'In(River, ChannelOccupied)':
            give_up_red = None
        elif e.text == 'Out(River, Release)' and give_up_red is not None:
            if e.ms - give_up_red < CHANNEL_CLEARANCE:
                found.append(Violation('P7', e.line, f'the river gives the span back {e.ms - give_up_red} ms after '
                                       f'the give-up, before CHANNEL_CLEARANCE = {CHANNEL_CLEARANCE} ms'))
            give_up_red = None
        if e.component == 'River':
            last_river = e.text
    return found


# Implements: P9
def _check_p9(entries):
    found = []
    last_green = None
    for e in entries:
        if e.text == 'Out(Road, Light(Green))':
            last_green = e.ms
        elif e.text == 'Out(Road, Light(Red))':
            if last_green is not None and e.ms - last_green < ROAD_MIN_OPEN:
                found.append(Violation('P9', e.line, f'the road closes {e.ms - last_green} ms after it opened, '
                                       f'before ROAD_MIN_OPEN = {ROAD_MIN_OPEN} ms'))
    return found


# Implements: P10
def _check_p10(entries):
    found = []
    last_red = None
    for e in entries:
        if e.text == 'Out(Road, Light(Red))':
            last_red = e.ms
        elif e.text == 'Out(Road, Release)':
            if last_red is None:
                found.append(Violation('P10', e.line, 'the road gives the span back without turning the road light red'))
            elif e.ms - last_red < CLEARANCE_TIME:
                found.append(Violation('P10', e.line, f'the road gives the span back {e.ms - last_red} ms after the '
                                       f'road light turned red, before CLEARANCE_TIME = {CLEARANCE_TIME} ms'))
    return found


# Implements: P12
def _check_p12(entries):
    found = []
    faulted = set()
    for e in entries:
        if e.direction == 'Out' and e.component in faulted:
            found.append(Violation('P12', e.line, f'the {e.component.lower()} controller sends after its alarm'))
        if e.text in ('Out(Road, Alarm)', 'Out(Span, Alarm)'):
            faulted.add(e.component)
    return found


CHECKERS = (_check_p1, _check_p2, _check_p3, _check_p7, _check_p9, _check_p10, _check_p12)


def check(path):
    """Every violation of a safety property in the actual log at `path`, in order."""
    entries = read_log(path)
    found = [v for checker in CHECKERS for v in checker(entries)]
    found.sort(key=lambda v: (v.line, int(v.prop[1:])))
    return found


def main(argv):
    args = list(argv)
    if len(args) == 2 and args[0] == '--dir':
        folder = Path(args[1])
        if not folder.is_dir():
            print(f'ERROR {folder}: not a directory', file=sys.stderr)
            return 2
        paths = sorted(folder.glob('*.actual.txt'))
        if not paths:
            print(f'ERROR {folder}: no *.actual.txt files found', file=sys.stderr)
            return 2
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
