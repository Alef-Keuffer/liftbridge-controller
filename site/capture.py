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
newest actual log's modification time). Only the Python standard library is used.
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
            lines = [list(line) for line in tracecheck.read_actual(path)]
            shutil.copyfile(path, out / path.name)
            runs.append({'file': path.name, 'lines': lines, 'tracecheck': trace, 'safetycheck': safety})
        scenario = {'name': name, 'sha': sha, 'date': date,
                    'alternatives': len(tracecheck.read_expected(expected)), 'runs': runs}
        (out / f'{name}.json').write_text(json.dumps(scenario, indent=1) + '\n', encoding='utf-8')
        passed = all(r['tracecheck']['matched'] and not r['safetycheck'] for r in runs)
        index.append({'name': name, 'runs': len(runs), 'passed': passed})
    text = json.dumps({'sha': sha, 'date': date, 'scenarios': index}, indent=1) + '\n'
    (out / 'index.json').write_text(text, encoding='utf-8')


def main():
    actuals = ROOT / 'ada' / 'target' / 'scenarios'
    logs = list(actuals.glob('*' + ACTUAL))
    if not logs:
        print(f'ERROR {actuals}: no *{ACTUAL} files; run `alr test` in ada/ first', file=sys.stderr)
        return 2
    sha = subprocess.run(['git', '-C', str(ROOT), 'rev-parse', 'HEAD'], check=True,
                         capture_output=True, text=True).stdout.strip()
    newest = max(p.stat().st_mtime for p in logs)
    date = datetime.datetime.fromtimestamp(newest, datetime.timezone.utc).strftime('%Y-%m-%d')
    out = Path(__file__).resolve().parent / 'runs'
    for old in out.glob('*'):  # a stale run of a renamed scenario must not survive
        if old.is_file() and old.name != 'model.json':  # model.json, model/: capture_model.py, tlctrace.py
            old.unlink()
    capture(ROOT / 'scenarios', actuals, out, sha, date)
    print(f'captured {len(logs)} actual logs at {sha[:7]} ({date}) into {out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
