#!/usr/bin/env python3
"""capture_model: runs TLC on the unchanged model and records what it checked.

    python site/capture_model.py

Runs TLC the way .github/workflows/tlc.yml does, with the tla2tools.jar of the
version it pins (from ~/.cache/tla2tools/<version>/, or the path in $TLA2TOOLS),
and writes site/runs/model.json for the "About the model" page (ADR-0015, Q15):
every INVARIANT and PROPERTY of model/LiftBridge.cfg, each with a GitHub
permalink to its definition in model/LiftBridge.tla, and the run's distinct-state
count and date, and copies the module into site/runs/model/src/ for the
source panel. TLC v1.7.4 has no JSON export, so its text output is parsed.
The permalinks pin the last commit that changed the model, which must be the
model checked: a model with uncommitted changes is refused.
Only the Python standard library is used.
"""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import capture

ROOT = Path(__file__).resolve().parent.parent
MODEL = 'model/LiftBridge.tla'
CONFIG = 'model/LiftBridge.cfg'
KEYWORDS = {'SPECIFICATION', 'INIT', 'NEXT', 'CONSTANT', 'CONSTANTS', 'SYMMETRY', 'VIEW', 'ALIAS',
            'CONSTRAINT', 'CONSTRAINTS', 'ACTION_CONSTRAINT', 'ACTION_CONSTRAINTS',
            'CHECK_DEADLOCK', 'POSTCONDITION'}
SECTIONS = {'INVARIANT': 'invariants', 'INVARIANTS': 'invariants',
            'PROPERTY': 'properties', 'PROPERTIES': 'properties'}


def parse_cfg(text):
    """The names under each INVARIANT(S) and PROPERTY(IES) keyword, in order."""
    found = {'invariants': [], 'properties': []}
    section = None
    for line in text.splitlines():
        words = line.split('\\*')[0].split()
        if words and (words[0] in KEYWORDS or words[0] in SECTIONS):  # a keyword starts a section
            section = SECTIONS.get(words[0])
            words = words[1:]
        if section:
            found[section] += words
    return found


def definitions(tla):
    """The 1-based line where each name is defined (`Name ==` at a line's start)."""
    lines = {}
    for number, line in enumerate(tla.splitlines(), 1):
        match = re.match(r'(\w+)\s*(\(.*\))?\s*==', line)
        if match:
            lines.setdefault(match.group(1), number)
    return lines


def definition_lines(tla, names):
    """definitions(tla) of `names` only, refused if any is not defined."""
    found = definitions(tla)
    lines = {name: found[name] for name in names if name in found}
    missing = [name for name in names if name not in lines]
    if missing:
        raise KeyError(f'no definition of {", ".join(missing)}')
    return lines


def parse_tlc(log):
    """TLC's version, run date, verdict and final statistics, from its text output."""
    final = re.findall(r'^(\d+) states generated, (\d+) distinct states found', log, re.M)
    if not final:
        raise ValueError('TLC output has no final state counts')
    version = re.search(r'^TLC2 Version (\S+)', log, re.M)
    date = re.search(r'^Starting\.\.\. \((\d{4}-\d\d-\d\d)', log, re.M)
    depth = re.search(r'depth of the complete state graph search is (\d+)', log)
    return {'version': version and version.group(1), 'date': date and date.group(1),
            'passed': 'Model checking completed. No error has been found.' in log,
            'generated': int(final[-1][0]), 'distinct': int(final[-1][1]),
            'depth': depth and int(depth.group(1))}


def snapshot(cfg, tla, log, repo, sha):
    """What the page shows: the run's statistics and each checked name with its permalink."""
    names = parse_cfg(cfg)
    lines = definition_lines(tla, names['invariants'] + names['properties'])
    url = f'https://github.com/{repo}/blob/{sha}/{MODEL}#L'
    snap = dict(parse_tlc(log), sha=sha, repo=repo)
    for kind, listed in names.items():
        snap[kind] = [{'name': n, 'line': lines[n], 'url': url + str(lines[n])} for n in listed]
    return snap


def tlc_version(workflow):
    """The tla2tools version tlc.yml pins."""
    found = re.search(r'TLA_VERSION:\s*(\S+)', workflow)
    if not found:
        raise ValueError('no TLA_VERSION in tlc.yml')
    return found.group(1)


def sources(root):
    """The files the model capture ships: the module, which the page cites, and the
    demo modules, whose actions the TLC traces cite (Source panel, Q8; issue #223)."""
    demos = sorted(p.relative_to(root).as_posix() for p in (Path(root) / 'model' / 'demos').glob('*.tla'))
    return [MODEL, *demos]


def copy_sources(root, out):
    """Copy sources(root) into `out`. capture_model.py and tlctrace.py both call it,
    so each leaves model/src/ holding the same set."""
    capture.copy_sources(root, sources(root), out)


def git(*args):
    return subprocess.run(['git', '-C', str(ROOT), *args], check=True,
                          capture_output=True, text=True).stdout.strip()


def main():
    if git('status', '--porcelain', '--', MODEL, CONFIG):
        print(f'ERROR {MODEL}: uncommitted changes; the permalinks would not match', file=sys.stderr)
        return 2
    try:
        version = tlc_version((ROOT / '.github/workflows/tlc.yml').read_text(encoding='utf-8'))
    except ValueError as e:
        print(f'ERROR {e}', file=sys.stderr)
        return 2
    jar = os.environ.get('TLA2TOOLS', str(Path.home() / '.cache' / 'tla2tools' / version / 'tla2tools.jar'))
    if not Path(jar).is_file():
        print(f'ERROR {jar}: no tla2tools.jar {version}; set $TLA2TOOLS', file=sys.stderr)
        return 2
    run = subprocess.run(['java', '-XX:+UseParallelGC', '-cp', jar, 'tlc2.TLC', '-workers', 'auto',
                          '-coverage', '1', '-cleanup', '-config', CONFIG, MODEL],
                         cwd=str(ROOT), capture_output=True, text=True)
    sha = git('log', '-1', '--format=%H', '--', MODEL, CONFIG)
    repo = subprocess.run(['gh', 'repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'],
                          cwd=str(ROOT), check=True, capture_output=True, text=True).stdout.strip()
    snap = snapshot((ROOT / CONFIG).read_text(encoding='utf-8'), (ROOT / MODEL).read_text(encoding='utf-8'), run.stdout, repo, sha)
    snap['tla2tools'] = version
    if not snap['passed'] or run.returncode:
        print(run.stdout[-2000:], file=sys.stderr)
        print('ERROR TLC did not pass; nothing written', file=sys.stderr)
        return 1
    out = Path(__file__).resolve().parent / 'runs' / 'model.json'
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(snap, indent=1) + '\n', encoding='utf-8')
    copy_sources(ROOT, out.parent / 'model' / 'src')
    print(f'captured TLC {snap["version"]}: {snap["distinct"]} distinct states ({snap["date"]}) into {out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
