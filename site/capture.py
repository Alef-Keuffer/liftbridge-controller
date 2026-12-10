#!/usr/bin/env python3
"""capture: copies Ada's actual logs into the showcase, with their verdicts.

    python site/capture.py

Run after `alr test` in ada/. Reads every `<name>.expected.txt` in scenarios/
and its actual logs in ada/target/scenarios/ (`<name>.actual.txt`, or
`<name>.run<k>.actual.txt` for a scenario with alternatives), and writes into
site/runs/ a copy of each actual log, one `<name>.json` per scenario and
`index.json` (ADR-0015). Each run gets its tracecheck and safetycheck verdicts,
computed here by importing both packages unchanged; the player rechecks
nothing. The snapshot carries the commit SHA and the date of the run (the
newest actual log's modification time). Each line carries the ids of the
expected line it matched, each scenario its `Verifies:` list, and `ids.json`
says where each id lives, as GitHub permalinks pinned to that SHA; every file it
cites is copied into site/runs/src/<path> for the source panel. Only the
Python standard library is used.
"""

import datetime
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / 'tracecheck'), str(ROOT / 'safetycheck')]
import safetycheck  # noqa: E402
import tracecheck  # noqa: E402

EXPECTED = '.expected.txt'
ACTUAL = '.actual.txt'
REPO = 'https://github.com/Alef-Keuffer/liftbridge-controller'  # where the permalinks point
ID = re.compile(r'\b(?:AS|[JAEPCXTDSM])\d+\b')  # the id kinds of SPEC.md and TEST.md
SPEC_ROW = re.compile(r'^\|\s*((?:AS|[A-Z])\d+)\s*\||:\s(T\d+)\b')  # a table row, or a transition in a figure
COMMENT = re.compile(r'^\s*(--|\\\*)')  # an Ada or TLA+ comment's start


def number_order(name):
    """`s10_x` after `s2_y`: by the digits in the name, then by the name."""
    return [int(d) for d in re.findall(r'\d+', name)], name


def run_files(actuals, name):
    """The actual logs of a scenario: its one log, or its runs in run order."""
    runs = sorted(actuals.glob(f'{name}.run*{ACTUAL}'), key=lambda p: number_order(p.name))
    return runs or [actuals / (name + ACTUAL)]


def verdicts(expected, actual):
    matched, problems = tracecheck.check(expected, actual, tracecheck.DEFAULT_SLACK)
    return {'matched': matched, 'problems': problems or []}, [str(v) for v in safetycheck.check(actual)]


def ids_in(text):
    """The ids in a text, in order, each once."""
    return list(dict.fromkeys(ID.findall(text)))


def line_ids(expected, log, matched):
    """For each log line, the ids in the comment of the expected line that
    `tracecheck.align` matched it to: none in a `...` gap, or if no alternative matched."""
    ids = [[] for _ in log]
    if matched:
        comments = [raw.partition('#')[2] for raw in expected.read_text(encoding='utf-8').splitlines()]
        alternative = tracecheck.read_expected(expected)[matched - 1]
        for line, at in zip(alternative, tracecheck.align(log, alternative)):
            if at is not None:
                ids[at] = ids_in(comments[line.number - 1])
    return ids


def verifies(expected):
    """The expected log's header `# Verifies:` list, joined over its comment lines."""
    parts = []
    for raw in expected.read_text(encoding='utf-8').splitlines():
        text = raw[1:].strip() if raw.startswith('#') else ''
        if not parts and text.startswith('Verifies:'):
            parts.append(text[len('Verifies:'):].strip())
        elif parts and text:
            parts.append(text)
        elif parts:
            break
    return ' '.join(parts)


def tags(path, marker):
    """(line number, ids) of each `marker` tag in a file: a tag goes on over the next
    comment lines while it ends with a comma, and ids in parentheses are notes."""
    lines = path.read_text(encoding='utf-8').splitlines()
    for number, raw in enumerate(lines, 1):
        if marker not in raw:
            continue
        text = raw.split(marker, 1)[1].strip()
        follow = number
        while text.endswith(',') and follow < len(lines):
            text += ' ' + COMMENT.sub('', lines[follow]).strip()
            follow += 1
        yield number, ids_in(re.sub(r'\([^)]*\)', '', text))


def id_index(root):
    """Where each id lives: its SPEC.md (or TEST.md) row, its TLA+ actions
    (`\\* Implements:`), its Ada code (`Implements:`) and its AUnit tests (`Verifies:`),
    as [path, line] pairs relative to `root`."""
    index = {}

    def add(kind, path, number, found):
        for i in found:
            entry = index.setdefault(i, {'spec': [], 'tla': [], 'ada': [], 'aunit': []})
            entry[kind].append([path.relative_to(root).as_posix(), number])

    for doc in (root / 'SPEC.md', root / 'TEST.md'):
        for number, raw in enumerate(doc.read_text(encoding='utf-8').splitlines(), 1):
            add('spec', doc, number, [i for m in SPEC_ROW.findall(raw) for i in m if i])
    sources = [('tla', [root / 'model' / 'LiftBridge.tla'], 'Implements:'),
               ('ada', sorted((root / 'ada' / 'src').rglob('*.ad[sb]')), 'Implements:'),
               ('aunit', sorted((root / 'ada' / 'tests' / 'src').rglob('*.ad[sb]')), 'Verifies:')]
    for kind, paths, marker in sources:
        for path in paths:
            for number, found in tags(path, marker):
                add(kind, path, number, found)
    return index


def cited_paths(index):
    """Every path an id index cites, each once, in order of first citation."""
    return list(dict.fromkeys(path for entry in index.values() for spots in entry.values() for path, _ in spots))


def copy_sources(root, paths, out):
    """Copy each path, relative to `root`, into `out` at the same path, so the source
    panel shows the captured text offline (Source panel, Q1, Q8). `out` is cleared
    first, so a file no longer cited does not linger."""
    if out.exists():
        shutil.rmtree(out)
    for path in paths:
        (out / path).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(root / path, out / path)


def capture(scenarios, actuals, out, sha, date):
    """Write the snapshot of `actuals` into `out`. An expected log with no actual
    log raises FileNotFoundError, so a capture is never partial."""
    out.mkdir(parents=True, exist_ok=True)
    names = sorted((p.name[:-len(EXPECTED)] for p in scenarios.glob('*' + EXPECTED)), key=number_order)
    index = []
    for name in names:
        expected = scenarios / (name + EXPECTED)
        runs = []
        for path in run_files(actuals, name):
            trace, safety = verdicts(expected, path)
            log = tracecheck.read_actual(path)
            shutil.copyfile(path, out / path.name)
            runs.append({'file': path.name, 'lines': [list(line) for line in log],
                         'ids': line_ids(expected, log, trace['matched']),
                         'tracecheck': trace, 'safetycheck': safety})
        scenario = {'name': name, 'sha': sha, 'date': date, 'verifies': verifies(expected),
                    'alternatives': len(tracecheck.read_expected(expected)), 'runs': runs}
        (out / f'{name}.json').write_text(json.dumps(scenario, indent=1) + '\n', encoding='utf-8')
        passed = all(r['tracecheck']['matched'] and not r['safetycheck'] for r in runs)
        index.append({'name': name, 'runs': len(runs), 'passed': passed})
    text = json.dumps({'sha': sha, 'date': date, 'scenarios': index}, indent=1) + '\n'
    (out / 'index.json').write_text(text, encoding='utf-8')


def head_sha():
    return git('rev-parse', 'HEAD')


def git(*args, root=ROOT):
    return subprocess.run(['git', '-C', str(root), *args], check=True,
                          capture_output=True, text=True).stdout.strip()


def uncommitted(paths, root=ROOT):
    """`git status --porcelain` of `paths`, empty when they are committed. No paths
    gives nothing: git given no path would report the whole tree."""
    return git('status', '--porcelain', '--', *paths, root=root) if paths else ''


def main():
    actuals = ROOT / 'ada' / 'target' / 'scenarios'
    logs = list(actuals.glob('*' + ACTUAL))
    if not logs:
        print(f'ERROR {actuals}: no *{ACTUAL} files; run `alr test` in ada/ first', file=sys.stderr)
        return 2
    index = id_index(ROOT)
    sources = cited_paths(index)
    if uncommitted(sources):  # the copies must be the files at the captured SHA
        print('ERROR cited sources have uncommitted changes; commit them first', file=sys.stderr)
        return 2
    sha = head_sha()
    newest = max(p.stat().st_mtime for p in logs)
    date = datetime.datetime.fromtimestamp(newest, datetime.timezone.utc).strftime('%Y-%m-%d')
    out = Path(__file__).resolve().parent / 'runs'
    for old in out.glob('*'):  # a stale run of a renamed scenario must not survive
        if old.is_file() and old.name != 'model.json':  # model.json, model/: capture_model.py, tlctrace.py
            old.unlink()
    capture(ROOT / 'scenarios', actuals, out, sha, date)
    ids = {'base': f'{REPO}/blob/{sha}/', 'ids': index}
    (out / 'ids.json').write_text(json.dumps(ids, indent=1) + '\n', encoding='utf-8')
    copy_sources(ROOT, sources, out / 'src')
    print(f'captured {len(logs)} actual logs at {sha[:7]} ({date}) into {out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
