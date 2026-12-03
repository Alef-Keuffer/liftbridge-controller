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
from typing import FrozenSet, NamedTuple, Optional

# tracecheck/ is copied unchanged from the airlock, so it is imported from its sibling folder.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'tracecheck'))
from tracecheck import TIME  # noqa: E402

# SPEC.md, section 2.2: the required times the safety properties name, in ms.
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


def read_log(lines, name):
    """Parsed entries for each message of an actual log's `lines`; errors name the log `name`."""
    log = []
    for number, raw in enumerate(lines, 1):
        text, _, comment = raw.partition('#')
        text = ' '.join(text.split())
        if not text:
            continue
        m = TIME.search('#' + comment)
        if not m:
            raise ValueError(f'{name}, line {number}: no time ("# <ms> ms") after "{text}"')
        if text not in MESSAGES and not START_TIMER.match(text):
            raise ValueError(f'{name}, line {number}: "{text}" is not a message of SPEC.md, section 3.1')
        head = MESSAGE_HEAD.match(text)
        log.append(Entry(number, int(m.group(1)), head.group(1), head.group(2), text))
    return log


# Implements: P1, P2, P3, P7, P9, P12
class Bridge(NamedTuple):
    """The bridge as the log has it so far: everything a safety property looks at."""
    span: str = 'down'  # 'down', 'rising', 'raised' or 'lowering'
    light_red: bool = False
    barriers_down: bool = False
    span_occupied: bool = False
    signal_green: bool = False
    channel_occupied: bool = False
    last_river: Optional[str] = None  # the river's last message, to see a give-up (P7)
    give_up_ms: Optional[int] = None  # the give-up's Out(River, Signal(Red)), until the next Release (P7)
    green_ms: Optional[int] = None  # the last Out(Road, Light(Green)) (P9)
    alarmed: FrozenSet[str] = frozenset()  # the controllers that have raised an alarm (P12)


# At rest (SPEC.md, section 1): the span down, the road open.
AT_REST = Bridge()

# A motor command moves the span only from the position it starts from: P1 runs from a
# Motor(Raise) to the next In(Span, Down), and P3 from an In(Span, Raised) to the next Motor(Lower).
MOVES = {
    ('down', 'Out(Span, Motor(Raise))'): 'rising',
    ('raised', 'Out(Span, Motor(Lower))'): 'lowering',
}

# The message that sets each field, by its new value.
SETS = {
    'In(Span, Raised)': {'span': 'raised'},
    'In(Span, Down)': {'span': 'down'},
    'Out(Road, Light(Red))': {'light_red': True},
    'Out(Road, Light(Green))': {'light_red': False},
    'In(Road, BarriersDown)': {'barriers_down': True},
    'Out(Road, Barriers(Up))': {'barriers_down': False},
    'In(Road, SpanOccupied)': {'span_occupied': True},
    'In(Road, SpanClear)': {'span_occupied': False},
    'Out(River, Signal(Green))': {'signal_green': True},
    'Out(River, Signal(Red))': {'signal_green': False},
    'In(River, ChannelOccupied)': {'channel_occupied': True, 'give_up_ms': None},
    'In(River, ChannelClear)': {'channel_occupied': False},
    'Out(River, Release)': {'give_up_ms': None},
}


def step(bridge, e):
    """The bridge after entry `e`."""
    bridge = bridge._replace(span=MOVES.get((bridge.span, e.text), bridge.span))._replace(**SETS.get(e.text, {}))
    if e.text == 'Out(River, Signal(Red))' and bridge.last_river == 'In(River, Timeout)':
        bridge = bridge._replace(give_up_ms=e.ms)  # the boat signal turns red on the give-up timer
    if e.text == 'Out(Road, Light(Green))':
        bridge = bridge._replace(green_ms=e.ms)
    if e.text in ('Out(Road, Alarm)', 'Out(Span, Alarm)'):
        bridge = bridge._replace(alarmed=bridge.alarmed | {e.component})
    if e.component == 'River':
        bridge = bridge._replace(last_river=e.text)
    return bridge


def replay(entries):
    """Each entry with the bridge before and after it, in order."""
    bridge = AT_REST
    for e in entries:
        after = step(bridge, e)
        yield bridge, e, after
        bridge = after


# Each rule looks at the bridge before an entry and the entry, and returns its violation or None.

# Implements: P1
def _p1(b, e):
    if e.text == 'Out(Span, Motor(Raise))' and not (b.light_red and b.barriers_down and not b.span_occupied):
        return 'the span rises while the road is not closed or the span is not clear'
    if b.span != 'down' and e.text in ('Out(Road, Light(Green))', 'Out(Road, Barriers(Up))', 'In(Road, SpanOccupied)'):
        return 'the road is no longer closed, or the span not clear, while the span is not down'
    return None


# Implements: P2
def _p2(b, e):
    if e.text == 'Out(Span, Motor(Lower))' and b.channel_occupied:
        return 'the span lowers while a boat is in the channel'
    return None


# Implements: P3
def _p3(b, e):
    if e.text == 'Out(River, Signal(Green))' and b.span != 'raised':
        return 'the boat signal turns green while the span is not raised'
    if e.text == 'Out(Span, Motor(Lower))' and b.signal_green:
        return 'the span lowers while the boat signal is green'
    return None


# Implements: P7
def _p7(b, e):
    if e.text == 'Out(River, Release)' and b.give_up_ms is not None and e.ms - b.give_up_ms < CHANNEL_CLEARANCE:
        return (f'the river gives the span back {e.ms - b.give_up_ms} ms after '
                f'the give-up, before CHANNEL_CLEARANCE = {CHANNEL_CLEARANCE} ms')
    return None


# Implements: P9
def _p9(b, e):
    if e.text == 'Out(Road, Light(Red))' and b.green_ms is not None and e.ms - b.green_ms < ROAD_MIN_OPEN:
        return (f'the road closes {e.ms - b.green_ms} ms after it opened, '
                f'before ROAD_MIN_OPEN = {ROAD_MIN_OPEN} ms')
    return None


# Implements: P12
def _p12(b, e):
    if e.direction == 'Out' and e.component in b.alarmed:
        return f'the {e.component.lower()} controller sends after its alarm'
    return None


RULES = (('P1', _p1), ('P2', _p2), ('P3', _p3), ('P7', _p7), ('P9', _p9), ('P12', _p12))


def check_lines(lines, name):
    """Every violation of a safety property in an actual log's `lines`, in order; errors name the log `name`."""
    found = []
    for before, e, _ in replay(read_log(lines, name)):
        for prop, rule in RULES:
            why = rule(before, e)
            if why:
                found.append(Violation(prop, e.line, why))
    return found


def check(path):
    """Every violation of a safety property in the actual log at `path`, in order."""
    return check_lines(Path(path).read_text(encoding='utf-8').splitlines(), path)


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
