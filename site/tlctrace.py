#!/usr/bin/env python3
"""tlctrace: runs TLC on every demo in model/demos/ and captures its trace.

    python site/tlctrace.py [path/to/tla2tools.jar]   (default: $TLA2TOOLS, else the cache of the version tlc.yml pins)

Each demo must fail with its named invariant (ADR-0015, Showcase Q16, Q17):
a trap over the unchanged model gives a witness trace, and the mutant model
gives a counterexample. The script exits 1 if any demo fails otherwise or
passes, so tlc.yml runs it as the demo guard. Each trace is written to
site/runs/model/<demo>.json, with site/runs/model/index.json listing them,
for the player's model mode. Each step carries the file and line of its
action's definition, in model/LiftBridge.tla or the demo's module, copied into
site/runs/model/src/ for the source drawer. Only the Python standard library is used.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import capture
import capture_model

ROOT = Path(__file__).resolve().parent.parent

# (demo = its .cfg, module, the invariant it must violate, kind, what the trace shows)
DEMOS = [
    ('BoatPasses', 'Traps', 'Trap_NoBoatPasses', 'witness',
     'A boat asks for the span, the road closes, the span rises and the boat passes.'),
    ('SpanFault', 'Traps', 'Trap_NoSpanFault', 'witness',
     'The span gets stuck rising: the movement timer runs out and the span controller latches Fault.'),
    ('BrokenBarriers', 'BrokenBarriers', 'Inv_Phys_P1', 'mutant',
     'A broken road controller releases the span before the barriers are down; TLC finds the span rising while the barriers are still up.'),
]

VIOLATED = re.compile(r'^Error: Invariant (\w+) is violated\.$', re.M)
STATE = re.compile(r'^State \d+: <(\w+)[^>]*>$')
TOKEN = re.compile(r'"[^"]*"|<<|>>|,|TRUE|FALSE|-?\d+')


def value(text):
    """A TLA+ value as JSON: strings, integers, booleans and sequences."""
    tokens = TOKEN.findall(text)
    parsed, rest = _value(tokens)
    if rest:
        raise ValueError(f'unparsed value: {text!r}')
    return parsed


def _value(tokens):
    head, rest = tokens[0], tokens[1:]
    if head == '<<':
        items = []
        while rest[0] != '>>':
            item, rest = _value(rest)
            items.append(item)
            if rest[0] == ',':
                rest = rest[1:]
        return items, rest[1:]
    if head.startswith('"'):
        return head[1:-1], rest
    if head in ('TRUE', 'FALSE'):
        return head == 'TRUE', rest
    return int(head), rest


def parse(text):
    """The invariant TLC reports violated and the behaviour up to it, as
    {'invariant': name, 'steps': [{'action': name, 'state': {var: value}}]}.
    The first step's action is `Init`. Raises ValueError with no violation."""
    found = VIOLATED.search(text)
    if not found:
        raise ValueError('TLC reported no violated invariant')
    steps, lines = [], []

    def flush():
        if steps:
            for line in lines:
                name, _, rhs = line[3:].partition(' = ')
                steps[-1]['state'][name] = value(rhs)
        lines.clear()

    for line in text[found.end():].splitlines():
        start = STATE.match(line)
        if start:
            flush()
            action = start.group(1)
            steps.append({'action': 'Init' if action == 'Initial' else action, 'state': {}})
        elif line.startswith('/\\ '):
            lines.append(line)
        elif line.startswith(' ') and lines:
            lines[-1] += line  # TLC wraps a long value over indented lines
        elif steps and not line.strip():
            flush()
    flush()
    return {'invariant': found.group(1), 'steps': steps}


def check(text, invariant):
    """parse(text), refused unless the violated invariant is `invariant`."""
    trace = parse(text)
    if trace['invariant'] != invariant:
        raise ValueError(f"violated {trace['invariant']}, not {invariant}")
    return trace


def action_lines(trace, modules):
    """The trace with each step given the `file` and `line` where its action is
    defined, the first of `modules` ([(path, text)]) that defines it, for the
    source drawer (ADR-0015, source panel amendment). Raises ValueError for an
    action no module defines."""
    found = [(path, capture_model.definitions(text)) for path, text in modules]
    for step in trace['steps']:
        where = next(((path, lines[step['action']]) for path, lines in found if step['action'] in lines), None)
        if not where:
            raise ValueError(f"no definition of action {step['action']}")
        step['file'], step['line'] = where
    return trace


def run_tlc(jar, demo, module):
    """TLC's output for one demo, run in a scratch folder that holds the model
    and the demos side by side: TLC 1.7.4 found no EXTENDS LiftBridge across folders."""
    with tempfile.TemporaryDirectory() as tmp:
        shutil.copy(str(ROOT / 'model' / 'LiftBridge.tla'), tmp)
        for path in (ROOT / 'model' / 'demos').iterdir():
            shutil.copy(str(path), tmp)
        result = subprocess.run(['java', '-cp', str(jar), 'tlc2.TLC', '-workers', '1',
                                 '-metadir', str(Path(tmp) / 'states'),
                                 '-config', demo + '.cfg', module + '.tla'],
                                cwd=tmp, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                universal_newlines=True)
        return result.stdout


def unlisted(names):
    """Demo configs the guard would skip: every .cfg in model/demos/ must be in DEMOS."""
    listed = {demo for demo, *_ in DEMOS}
    return sorted(name for name in names if name not in listed)


def main(argv):
    missing = unlisted(p.stem for p in (ROOT / 'model' / 'demos').glob('*.cfg'))
    if missing:
        print(f'FAIL model/demos: {", ".join(missing)} not in DEMOS; add each with its invariant',
              file=sys.stderr)
        return 1
    version = capture_model.tlc_version((ROOT / '.github/workflows/tlc.yml').read_text(encoding='utf-8'))
    cached = Path.home() / '.cache' / 'tla2tools' / version / 'tla2tools.jar'
    jar = Path(argv[1] if len(argv) > 1 else os.environ.get('TLA2TOOLS', cached))
    out = ROOT / 'site' / 'runs' / 'model'
    out.mkdir(parents=True, exist_ok=True)
    sources = capture_model.sources(ROOT)
    if capture.uncommitted(sources):  # the copies must be the files at the pinned SHA
        print('ERROR model sources have uncommitted changes; commit them first', file=sys.stderr)
        return 2
    sha = capture.head_sha()
    modules = {path: (ROOT / path).read_text(encoding='utf-8') for path in sources}
    index, failed = [], 0
    for demo, module, invariant, kind, title in DEMOS:
        text = run_tlc(jar, demo, module)
        own = f'model/demos/{module}.tla'
        try:
            trace = action_lines(check(text, invariant),
                                 [(capture_model.MODEL, modules[capture_model.MODEL]), (own, modules[own])])
        except ValueError as e:
            print(f'FAIL {demo}: {e}\n{text}', file=sys.stderr)
            failed += 1
            continue
        record = {'demo': demo, 'module': module, 'kind': kind, 'title': title, 'sha': sha, **trace}
        (out / f'{demo}.json').write_text(json.dumps(record, indent=1) + '\n', encoding='utf-8')
        index.append({'demo': demo, 'kind': kind, 'title': title, 'invariant': invariant,
                      'steps': len(trace['steps'])})
        print(f'OK {demo}: violates {invariant} in {len(trace["steps"])} steps')
    if failed:
        return 1
    text = json.dumps({'sha': sha, 'demos': index}, indent=1) + '\n'
    (out / 'index.json').write_text(text, encoding='utf-8')
    capture.copy_sources(ROOT, sources, out / 'src')  # the modules the action lines cite
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
