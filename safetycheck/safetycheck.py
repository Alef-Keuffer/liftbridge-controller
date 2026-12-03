#!/usr/bin/env python3
"""safetycheck: checks an actual log, whole, against the safety properties.

    python safetycheck.py ACTUAL...
    python safetycheck.py --dir ACTUALS

The first form checks the given logs; the second checks every `*.actual.txt`
in ACTUALS. Each violation is reported with its property (SPEC.md, section
2.2) and its line. The exit code is 0 if every log is safe, 1 if one is not,
and 2 if a file cannot be read or holds a line that is not in SPEC.md's table
of the messages, if a folder is missing or is not a directory, if `--dir`
finds no `*.actual.txt`, or if the arguments are wrong (TEST.md, section 3.2).
A run that checks no log never passes. The log is in tracecheck's actual-log
format (tracecheck/README.md, in the folder next to this one). Only the Python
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


def read_lines(lines, name):
    """Parsed entries for each message of an actual log given as its lines; `name` names it in the errors."""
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


# Implements: P1, P2, P3, P7, P9, P12 (the state each rule reads)
class Bridge(NamedTuple):
    """The bridge as the log has told it so far. The defaults are at rest (SPEC.md, section 1)."""
    span: str = 'down'  # down, rising, raised or lowering
    light_red: bool = False
    barriers_down: bool = False
    span_occupied: bool = False
    signal_green: bool = False
    channel_occupied: bool = False
    last_river: Optional[str] = None  # the river controller's last message, to see the give-up
    give_up_ms: Optional[int] = None  # the give-up (P7), until the river releases or a boat is seen
    green_ms: Optional[int] = None  # the last time the road light turned green
    alarms: FrozenSet[str] = frozenset()  # the controllers that have raised an alarm


# What a message sets. The give-up, the times and the alarms are set in `step`.
SETS = {
    'Out(Span, Motor(Raise))': {'span': 'rising'},
    'In(Span, Raised)': {'span': 'raised'},
    'Out(Span, Motor(Lower))': {'span': 'lowering'},
    'In(Span, Down)': {'span': 'down'},
    'Out(Road, Light(Red))': {'light_red': True},
    'Out(Road, Light(Green))': {'light_red': False},
    'In(Road, BarriersDown)': {'barriers_down': True},
    'Out(Road, Barriers(Up))': {'barriers_down': False},
    'In(Road, SpanOccupied)': {'span_occupied': True},
    'In(Road, SpanClear)': {'span_occupied': False},
    'Out(River, Signal(Green))': {'signal_green': True},
    'Out(River, Signal(Red))': {'signal_green': False},
    'In(River, ChannelOccupied)': {'channel_occupied': True},
    'In(River, ChannelClear)': {'channel_occupied': False},
}


def step(state, e):
    """The bridge after the message `e`."""
    changes = dict(SETS.get(e.text, {}))
    if e.text == 'Out(River, Signal(Red))' and state.last_river == 'In(River, Timeout)':
        changes['give_up_ms'] = e.ms  # the boat signal turns red on the give-up timer (P7)
    elif e.text in ('In(River, ChannelOccupied)', 'Out(River, Release)'):
        changes['give_up_ms'] = None
    if e.text == 'Out(Road, Light(Green))':
        changes['green_ms'] = e.ms
    elif e.text in ('Out(Road, Alarm)', 'Out(Span, Alarm)'):
        changes['alarms'] = state.alarms | {e.component}
    if e.component == 'River':
        changes['last_river'] = e.text
    return state._replace(**changes)


def replay(entries):
    """The bridge before and after each message, as (before, message, after), from the bridge at rest."""
    before = Bridge()
    for e in entries:
        after = step(before, e)
        yield before, e, after
        before = after


# Each rule takes (before, message, after) and returns why the message breaks its property, or None.

def breach(holds, why):
    """The rule of an invariant: broken at the message after which `holds` stops holding, once per breach."""
    return lambda before, e, after: why if holds(before) and not holds(after) else None


# Implements: P1
def road_closed_unless_span_down(b):
    return b.span == 'down' or (b.light_red and b.barriers_down and not b.span_occupied)


# Implements: P3
def span_raised_while_signal_green(b):
    return not b.signal_green or b.span == 'raised'


# Implements: P2
def span_lowers_on_a_boat(b, e, _):
    if e.text == 'Out(Span, Motor(Lower))' and b.channel_occupied:
        return 'the span lowers while a boat is in the channel'
    return None


# Implements: P7
def river_releases_early(b, e, _):
    if e.text == 'Out(River, Release)' and b.give_up_ms is not None and e.ms - b.give_up_ms < CHANNEL_CLEARANCE:
        return (f'the river gives the span back {e.ms - b.give_up_ms} ms after '
                f'the give-up, before CHANNEL_CLEARANCE = {CHANNEL_CLEARANCE} ms')
    return None


# Implements: P9
def road_closes_early(b, e, _):
    if e.text == 'Out(Road, Light(Red))' and b.green_ms is not None and e.ms - b.green_ms < ROAD_MIN_OPEN:
        return f'the road closes {e.ms - b.green_ms} ms after it opened, before ROAD_MIN_OPEN = {ROAD_MIN_OPEN} ms'
    return None


# Implements: P12
def sends_after_alarm(b, e, _):
    if e.direction == 'Out' and e.component in b.alarms:
        return f'the {e.component.lower()} controller sends after its alarm'
    return None


RULES = {
    'P1': breach(road_closed_unless_span_down, 'the span is not down while the road is not closed or the span not clear'),
    'P2': span_lowers_on_a_boat,
    'P3': breach(span_raised_while_signal_green, 'the boat signal is green while the span is not raised'),
    'P7': river_releases_early,
    'P9': road_closes_early,
    'P12': sends_after_alarm,
}


def check_lines(lines, name):
    """Every violation of a safety property in the actual log given as its lines, in order.
    `name` names the log in the errors."""
    found = []
    for before, e, after in replay(read_lines(lines, name)):
        for prop, rule in RULES.items():
            why = rule(before, e, after)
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
