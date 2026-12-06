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
ROAD_MIN_OPEN = 30000

# Every log line of SPEC.md, section 3.1, table of the messages. A message between two
# controllers keeps only its sent copy in the actual log, so received copies are not here.
MESSAGES = {
    'In(Road, SpanOccupied)', 'In(Road, SpanClear)', 'In(Road, BarriersDown)', 'In(Road, BarriersUp)',
    'Out(Road, Light(Red))', 'Out(Road, Light(Green))', 'Out(Road, Barriers(Down))', 'Out(Road, Barriers(Up))',
    'Out(Road, Alarm)', 'In(River, ApproachOccupied)', 'In(River, ApproachClear)',
    'In(River, ChannelOccupied)', 'In(River, ChannelClear)', 'In(River, SignalRed)', 'Out(River, Signal(Green))',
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


# Implements: P1, P2, P3, P9, P12, P13, P14 (the state each rule reads)
class Bridge(NamedTuple):
    """The bridge as the log has told it so far. The defaults are at rest (SPEC.md, section 1)."""
    span: str = 'down'  # down, rising, raised or lowering
    light_red: bool = False
    barriers_down: bool = False
    barriers_up: bool = True
    span_occupied: bool = False
    signal_green: bool = False
    channel_occupied: bool = False
    signal_red: str = 'init'  # init, green, red_cmd or red_confirmed
    green_ms: Optional[int] = None  # the last time the road light turned green
    alarms: FrozenSet[str] = frozenset()  # the controllers that have raised an alarm


# What a message sets. The green timestamp, SignalRed confirmation, and the alarms are set in `step`.
SETS = {
    'Out(Span, Motor(Raise))': {'span': 'rising'},
    'In(Span, Raised)': {'span': 'raised'},
    'Out(Span, Motor(Lower))': {'span': 'lowering'},
    'In(Span, Down)': {'span': 'down'},
    'Out(Road, Light(Red))': {'light_red': True},
    'Out(Road, Light(Green))': {'light_red': False},
    'In(Road, BarriersDown)': {'barriers_down': True},
    'Out(Road, Barriers(Down))': {'barriers_up': False},
    'Out(Road, Barriers(Up))': {'barriers_down': False, 'barriers_up': False},
    'In(Road, BarriersUp)': {'barriers_up': True},
    'In(Road, SpanOccupied)': {'span_occupied': True},
    'In(Road, SpanClear)': {'span_occupied': False},
    'Out(River, Signal(Green))': {'signal_green': True, 'signal_red': 'green'},
    'Out(River, Signal(Red))': {'signal_green': False, 'signal_red': 'red_cmd'},
    'Out(River, Release)': {'signal_red': 'init'},
    'In(River, ChannelOccupied)': {'channel_occupied': True},
    'In(River, ChannelClear)': {'channel_occupied': False},
}


def step(state, e):
    """The bridge after the message `e`."""
    changes = dict(SETS.get(e.text, {}))
    if e.text == 'In(River, SignalRed)' and state.signal_red == 'red_cmd':
        changes['signal_red'] = 'red_confirmed'
    elif e.text == 'Out(Road, Light(Green))':
        changes['green_ms'] = e.ms
    elif e.text in ('Out(Road, Alarm)', 'Out(Span, Alarm)'):
        changes['alarms'] = state.alarms | {e.component}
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


# Implements: P2
def span_raised_while_channel_occupied(b):
    return not b.channel_occupied or b.span == 'raised'


# Implements: P3
def span_raised_while_signal_green(b):
    return not b.signal_green or b.span == 'raised'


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


# Implements: P13
def release_without_signal_red(b, e, _):
    if e.text == 'Out(River, Release)' and b.signal_red != 'red_confirmed':
        return 'the river gives the span back without SignalRed confirming Signal(Red) since the last Signal(Green) or Release'
    return None


# Implements: P14
def barriers_up_while_road_light_green(b):
    return b.light_red or b.barriers_up


RULES = {
    'P1': breach(road_closed_unless_span_down, 'the span is not down while the road is not closed or the span not clear'),
    'P2': breach(span_raised_while_channel_occupied, 'the channel is occupied while the span is not raised'),
    'P3': breach(span_raised_while_signal_green, 'the boat signal is green while the span is not raised'),
    'P9': road_closes_early,
    'P12': sends_after_alarm,
    'P13': release_without_signal_red,
    'P14': breach(barriers_up_while_road_light_green, 'the road light is green while the barriers are not confirmed up'),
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
