#!/usr/bin/env python3
"""propertycheck: checks an actual log, whole, against the properties.

    python propertycheck.py ACTUAL...
    python propertycheck.py --dir ACTUALS

The first form checks the given logs; the second checks every `*.actual.txt`
in ACTUALS against every property of SPEC.md, section 2.2: the safety
properties, the bounded responses and the robustness property. Each violation
is reported with its property and its line. The exit code is 0 if every log
holds every property, 1 if one does not, and 2 if a file cannot be read or holds a line that is not in SPEC.md's table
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
from tracecheck import DEFAULT_SLACK, TIME  # noqa: E402

# SPEC.md, section 2.2: the required times the properties name, in ms.
BARRIER_TIME = 5000
SPAN_TIME = 20000
CROSSING_TIME = 10000
BOAT_WAIT_LIMIT = 30000
ROAD_REOPEN_LIMIT = 25000
BOAT_GIVE_UP = 20000
CHANNEL_CLEARANCE = 5000
GIVE_UP_REOPEN_LIMIT = 30000
ROAD_MIN_OPEN = 30000
NEXT_BOAT_LIMIT = 85000
# TEST.md, section 3.4: how late a line may be beyond a `within` bound, threads being late
# (tracecheck's default, 500 ms). An `after` bound allows nothing less.
SLACK = DEFAULT_SLACK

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


# Implements: P1 to P9, P11, P12 (the state each rule reads)
class Bridge(NamedTuple):
    """The bridge as the log has told it so far. The defaults are at rest (SPEC.md, section 1)."""
    span: str = 'down'  # down, rising, raised or lowering
    light_red: bool = False
    barriers_down: bool = False
    span_occupied: bool = False
    signal_green: bool = False
    channel_occupied: bool = False
    approach_occupied: bool = False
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
    'In(River, ApproachOccupied)': {'approach_occupied': True},
    'In(River, ApproachClear)': {'approach_occupied': False},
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


# The bounded responses and the robustness property look ahead, so each rule takes the whole
# replay, a list of (before, message, after), and yields (line, why) for each violation. An
# obligation still open at the end of the log is a violation, even when its deadline falls after
# the last line: a run ends only after QUIET_TIME with nothing planned (grilling record, Q11).

def first_after(steps, i, text):
    """The index of the first message `text` after step i, or None."""
    return next((j for j in range(i + 1, len(steps)) if steps[j][1].text == text), None)


def car_stays(steps, start, deadline):
    """Whether a car is on the span between `start` and `deadline`, in ms, and stays on it longer
    than CROSSING_TIME from `start` or from when it came, the later (AS4, A1; grilling record,
    Q12). A car already on it at `start` counts, as in S5, if it stays that long after `start`."""
    for k, (_, e, _) in enumerate(steps):
        if e.text == 'In(Road, SpanOccupied)' and e.ms <= deadline:
            m = first_after(steps, k, 'In(Road, SpanClear)')
            leaves = steps[m][1].ms if m is not None else None
            if leaves is None or leaves - max(e.ms, start) > CROSSING_TIME:
                return True
    return False


def late(steps, i, response, limit, name, car=False):
    """Why the message `response` does not follow step i within `limit` ms plus SLACK, or None.
    An alarm before the response excuses it (Q13); with `car`, so does a car that stays (Q12)."""
    t = steps[i][1]
    j = first_after(steps, i, response)
    if (steps[j][0] if j is not None else steps[-1][2]).alarms:
        return None
    if car and car_stays(steps, t.ms, t.ms + limit):
        return None
    if j is None:
        return f'no "{response}" follows, within {name} = {limit} ms'
    gap = steps[j][1].ms - t.ms
    if gap > limit + SLACK:
        return f'"{response}" comes {gap} ms later, more than {name} = {limit} ms (+ SLACK = {SLACK} ms)'
    return None


# Implements: P4
def boat_waits(steps):
    for i, (b, e, _) in enumerate(steps):
        open_long = not b.light_red and (b.green_ms is None or e.ms - b.green_ms >= ROAD_MIN_OPEN)
        if e.text == 'In(River, ApproachOccupied)' and open_long:
            why = late(steps, i, 'Out(River, Signal(Green))', BOAT_WAIT_LIMIT, 'BOAT_WAIT_LIMIT', car=True)
            if why:
                yield e.line, f'a boat is seen at the approach, and {why}'


# Implements: P5
def road_stays_closed(steps):
    for i, (_, e, _) in enumerate(steps):
        if e.text == 'In(River, ChannelClear)':
            why = late(steps, i, 'Out(Road, Light(Green))', ROAD_REOPEN_LIMIT, 'ROAD_REOPEN_LIMIT')
            if why:
                yield e.line, f'the boat has left the channel, and {why}'


# Implements: P6
def signal_stays_green(steps):
    for i, (b, e, _) in enumerate(steps):
        if e.text == 'Out(River, Signal(Green))':
            why = late(steps, i, 'Out(River, Signal(Red))', BOAT_GIVE_UP, 'BOAT_GIVE_UP')
            if why:
                yield e.line, f'the boat signal turns green, and {why}'
        elif e.text == 'Out(River, Signal(Red))' and b.last_river == 'In(River, Timeout)':
            r = first_after(steps, i, 'Out(River, Release)')
            clearance = steps[i + 1:r if r is not None else len(steps)]
            if any(x.text == 'In(River, ChannelOccupied)' for _, x, _ in clearance):
                continue  # a boat entered during the channel clearance time: P5 applies once it has left
            why = late(steps, i, 'Out(Road, Light(Green))', GIVE_UP_REOPEN_LIMIT, 'GIVE_UP_REOPEN_LIMIT')
            if why:
                yield e.line, f'the boat signal turns red at the give-up, and {why}'


# Implements: P8
def next_boat_waits(steps):
    for i, (b, e, _) in enumerate(steps):
        if e.text != 'Out(River, Release)':
            continue
        g = first_after(steps, i, 'Out(Road, Light(Green))')
        window_ends = steps[g][1].ms + ROAD_MIN_OPEN if g is not None else float('inf')
        arrives = any(x.text == 'In(River, ApproachOccupied)' and x.ms < window_ends for _, x, _ in steps[i + 1:])
        if b.approach_occupied or arrives:
            why = late(steps, i, 'Out(River, Signal(Green))', NEXT_BOAT_LIMIT, 'NEXT_BOAT_LIMIT', car=True)
            if why:
                yield e.line, f'a boat waits for the next opening, and {why}'


# Each controller's movements: its commands, their confirmations, and its timeout (SPEC.md, D19).
MOVEMENTS = {
    'Road': (('Out(Road, Barriers(Down))', 'Out(Road, Barriers(Up))'),
             ('In(Road, BarriersDown)', 'In(Road, BarriersUp)'), BARRIER_TIME, 'BARRIER_TIME'),
    'Span': (('Out(Span, Motor(Raise))', 'Out(Span, Motor(Lower))'),
             ('In(Span, Raised)', 'In(Span, Down)'), SPAN_TIME, 'SPAN_TIME'),
}


# Implements: P11
def alarms_due(steps):
    """A movement confirmed within its time allows no alarm; one not confirmed within that time
    plus SLACK needs an alarm between its time and that plus SLACK after its command; in between,
    either is right (grilling record, Q14). Every alarm must be due."""
    entries = [e for _, e, _ in steps]
    for component, (commands, confirmations, limit, name) in MOVEMENTS.items():
        alarm, windows = f'Out({component}, Alarm)', []
        for i, c in enumerate(entries):
            if c.text not in commands:
                continue
            confirmed = next((e.ms - c.ms for e in entries[i + 1:] if e.text in confirmations), None)
            if confirmed is not None and confirmed <= limit:
                continue
            window = (c.ms + limit, c.ms + limit + SLACK)
            windows.append(window)
            if confirmed is not None and confirmed <= limit + SLACK:
                continue
            if not any(e.text == alarm and window[0] <= e.ms <= window[1] for e in entries[i + 1:]):
                yield c.line, (f'the movement is not confirmed within {name} = {limit} ms, and no alarm '
                               f'comes {limit} ms after it (+ SLACK = {SLACK} ms)')
        for e in entries:
            if e.text == alarm and not any(start <= e.ms <= end for start, end in windows):
                yield e.line, f'the alarm comes {name} = {limit} ms after no unconfirmed movement'


RESPONSES = {
    'P4': boat_waits,
    'P5': road_stays_closed,
    'P6': signal_stays_green,
    'P8': next_boat_waits,
    'P11': alarms_due,
}


def check_lines(lines, name):
    """Every violation of a property in the actual log given as its lines, in the order of their
    lines. `name` names the log in the errors."""
    steps = list(replay(read_lines(lines, name)))
    found = []
    for before, e, after in steps:
        for prop, rule in RULES.items():
            why = rule(before, e, after)
            if why:
                found.append(Violation(prop, e.line, why))
    for prop, rule in RESPONSES.items():
        found.extend(Violation(prop, line, why) for line, why in rule(steps))
    return sorted(found, key=lambda v: v.line)


def check(path):
    """Every violation of a property in the actual log at `path`, in the order of their lines."""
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
