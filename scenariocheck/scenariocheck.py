#!/usr/bin/env python3
"""scenariocheck: checks an implementation's folder of actual logs.

    python scenariocheck.py SCENARIOS ACTUALS

Pairs each `<name>.expected.txt` in SCENARIOS with `<name>.actual.txt` in
ACTUALS or, if the expected log has alternatives, with its 10 runs
`<name>.run<k>.actual.txt`, k from 1 to 10 (TEST.md, section 3.3). Runs
tracecheck and the property checker on each actual log, and reports how often
each alternative matched. Fails on a scenario with alternatives that has fewer
than 10 runs, on an expected log with no actual log, and on an actual log with
no expected log. The exit code is 0 if every log passes, 1 if one fails, and
2, like the tools it calls, if a file cannot be read, if a folder is missing
or is not a directory, if SCENARIOS holds no `*.expected.txt`, or if the
arguments are wrong (TEST.md, section 3.2). A run that checks no log never
passes. Only the Python standard library is used.
"""
# Implements: D10

import sys
from pathlib import Path

# tracecheck/ and propertycheck/ are imported from their sibling folders; tracecheck is copied unchanged.
ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / 'tracecheck'), str(ROOT / 'propertycheck')]
import propertycheck  # noqa: E402
import tracecheck  # noqa: E402

RUNS = 10  # TEST.md, section 3.3: runs of a scenario whose expected log has alternatives
EXPECTED = '.expected.txt'
ACTUAL = '.actual.txt'


def check_log(expected, actual):
    """(alternative matched or None, problems): tracecheck's, then the property checker's."""
    matched, problems = tracecheck.check(expected, actual, tracecheck.DEFAULT_SLACK)
    return matched, (problems or []) + [str(v) for v in propertycheck.check(actual)]


def main(argv):
    if len(argv) != 2:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    scenarios, actuals = Path(argv[0]), Path(argv[1])
    for folder in (scenarios, actuals):
        if not folder.is_dir():
            print(f'ERROR {folder}: not a directory', file=sys.stderr)
            return 2
    expected_logs = sorted(scenarios.glob('*' + EXPECTED))
    if not expected_logs:
        print(f'ERROR {scenarios}: no *{EXPECTED} files found', file=sys.stderr)
        return 2
    strays = {p.name for p in actuals.glob('*' + ACTUAL)}
    failed = unreadable = False
    for expected in expected_logs:
        name = expected.name[:-len(EXPECTED)]
        runs = [f'{name}.run{k}{ACTUAL}' for k in range(1, RUNS + 1)]
        try:
            count = len(tracecheck.read_expected(expected))
        except (OSError, ValueError) as e:
            print(f'ERROR {expected.name}: {e}')
            unreadable = True
            strays -= set(runs) | {name + ACTUAL}  # not strays: their expected log is unreadable
            continue
        wanted = runs if count > 1 else [name + ACTUAL]
        present = [f for f in wanted if f in strays]
        strays -= set(wanted)
        if count == 1 and not present:
            failed = True
            print(f'FAIL  {name}: no actual log')
        elif len(present) < len(wanted):
            failed = True
            print(f'FAIL  {name}: {len(present)} of {RUNS} runs')
        tally = [0] * count
        for f in present:
            try:
                matched, problems = check_log(expected, actuals / f)
            except (OSError, ValueError) as e:
                print(f'ERROR {f}: {e}')
                unreadable = True
                continue
            if matched:
                tally[matched - 1] += 1
            if problems:
                failed = True
                print(f'FAIL  {f}')
                for p in problems:
                    print(f'      {p}')
            else:
                print(f'ok    {f}')
        if count > 1:
            print(f'      {name}: {len(present)} runs; '
                  + ', '.join(f'alternative {n}: {c}' for n, c in enumerate(tally, 1)))
    for f in sorted(strays):
        failed = True
        print(f'FAIL  {f}: no expected log')
    return 2 if unreadable else 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
