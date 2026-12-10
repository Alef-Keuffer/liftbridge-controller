#!/usr/bin/env python3
"""capture: copies the Ada, Java and Rust actual logs into the showcase, with their verdicts.

    python3 site/capture.py --run [LANGUAGE ...]   # run the one commands, stamp them, capture
    python3 site/capture.py                        # capture the stamped runs as they are

`--run` runs each language's one command (TEST.md, section 3.2: `alr test`,
`mvn verify`, `cargo test && cargo clippy ...`) in its folder, all three if none
is named, and stamps the run in `<language>/target/showcase-run.json`, build
output no tracked file holds: the commit SHA it ran at, the command, its exit
status, and its start and end times. The capture then refuses a language with no
stamp, a mix of commit SHAs, a SHA other than HEAD, and an actual log written
outside its stamped run (Q7). It reads every `<name>.expected.txt` in scenarios/
and each language's actual logs in `<language>/target/scenarios/`
(`<name>.actual.txt`, or `<name>.run<k>.actual.txt` for a scenario with
alternatives), and writes a copy of each actual log, one `<name>.json` per
scenario and `index.json` (ADR-0015) into site/runs/ for Ada, where the player
reads them, and into site/runs/java/ and site/runs/rust/; `summary.json` holds
the summary table's numbers per language (Q23). Each run gets its tracecheck and
safetycheck verdicts, computed here by importing both packages unchanged; the
player rechecks nothing. The snapshot carries the commit SHA and the date of each
run (its stamp's end). Each line carries the expected line it matched
(narration, label, bounds with the measured time, or its `...` gap) and that
line's ids, each scenario its `Verifies:` list and its ids with ranges
expanded, and `ids.json` says where each id lives, as GitHub permalinks pinned
to that SHA, each tag marked unit-level or precise, and lists the lines of Ada's runs
that exercise each id. Every file it cites, and each scenario file, its expected
log and TEST.md, is copied into site/runs/src/<path> for the source panel. Only
the Python standard library is used.
"""

import argparse
import datetime
import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import NamedTuple, Tuple

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / 'tracecheck'), str(ROOT / 'safetycheck')]
import safetycheck  # noqa: E402
import tracecheck  # noqa: E402

EXPECTED = '.expected.txt'
ACTUAL = '.actual.txt'
STAMP = 'showcase-run.json'  # a run's stamp, in <language>/target/
CLOCK_SLACK = 1.0  # seconds: a file's time may lag the clock the stamp reads
REPO = 'https://github.com/Alef-Keuffer/liftbridge-controller'  # where the permalinks point
ID = re.compile(r'\b(?:AS|[JAEPCXTDSM])\d+\b')  # the id kinds of SPEC.md and TEST.md
SPEC_ROW = re.compile(r'^\|\s*((?:AS|[A-Z])\d+)\s*\||:\s(T\d+)\b')  # a table row, or a transition in a figure
RANGE = re.compile(r'\b(AS|[JAEPCXTDSM])(\d+) to \1(\d+)\b')  # "P1 to P5" in a `Verifies:` list
COMMENT = re.compile(r'^\s*(--|\\\*)')  # an Ada or TLA+ comment's start
TEST_MODULE = re.compile(r'^#\[cfg\(test\)\]')  # where a Rust file's inline unit tests start
UNIT = re.compile(r'^\s*(?:(?:not\s+)?overriding\s+)?(?:generic|package|procedure|function)\b')  # a unit's declaration


class Language(NamedTuple):
    """One implementation, as the capture sees it (Q7, Q23)."""
    name: str  # its folder, and the language the snapshot names: 'ada', 'java' or 'rust'
    out: str  # its folder under site/runs/: Ada's runs stay at the top, where the player reads them
    commands: Tuple[Tuple[str, ...], ...]  # its one command (TEST.md, section 3.2), run in its folder
    checks: Tuple[str, ...]  # what the one command checks, for the summary table, in TEST.md's words (section 3.2)
    controllers: Tuple[str, ...]  # the files of its road, river and span controllers


LANGUAGES = (
    Language('ada', '', (('alr', 'test'),),
             ('GNAT warnings as errors', 'AUnit unit tests', 'per-run scenario processes', 'proves every SPARK unit',
              'scenariocheck'),
             tuple(f'ada/src/system/{unit}_controller.{ext}' for unit in ('road', 'river', 'span')
                   for ext in ('ads', 'adb'))),
    Language('java', 'java', (('mvn', 'verify'),),
             ('JUnit 5', 'compiler warnings as errors', 'SpotBugs', 'scenariocheck'),
             tuple(f'java/src/main/java/liftbridge/{unit}Controller.java' for unit in ('Road', 'River', 'Span'))),
    Language('rust', 'rust', (('cargo', 'test'), ('cargo', 'clippy', '--all-targets', '--', '-D', 'warnings')),
             ('every test', 'Clippy --all-targets -- -D warnings', 'scenariocheck'),
             tuple(f'rust/src/{unit}_controller.rs' for unit in ('road', 'river', 'span'))),
)


def command_text(language):
    """The one command as TEST.md writes it."""
    return ' && '.join(' '.join(argv) for argv in language.commands)


def number_order(name):
    """`s10_x` after `s2_y`: by the digits in the name, then by the name."""
    return [int(d) for d in re.findall(r'\d+', name)], name


def scenario_names(scenarios):
    """The scenarios with an expected log in `scenarios`, in number order."""
    return sorted((p.name[:-len(EXPECTED)] for p in scenarios.glob('*' + EXPECTED)), key=number_order)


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


def matched_lines(expected, log, matched):
    """For each log line, the expected line `tracecheck.align` matched it to: its line
    number, narration (its comment), label, and bounds with the time measured from the
    two lines' `ms`, or the `...` whose gap it fell in (`gap`). All None if no
    alternative matched. Display data only: nothing is rechecked
    (player traceability, Q2)."""
    entries = [None] * len(log)
    if not matched:
        return entries
    comments = [raw.partition('#')[2].strip() for raw in expected.read_text(encoding='utf-8').splitlines()]
    alternative = tracecheck.read_expected(expected)[matched - 1]
    times, gap, unfilled = {}, None, 0  # unfilled: the first log line with no entry yet
    for line, at in zip(alternative, tracecheck.align(log, alternative)):
        entry = {'line': line.number, 'narration': comments[line.number - 1], 'label': line.label,
                 'bounds': [], 'gap': at is None}
        if at is None:
            gap = entry
            continue
        entries[unfilled:at] = [gap] * (at - unfilled)
        ms_at = log[at][0]
        if line.label:
            times[line.label] = ms_at
        entry['bounds'] = [{'kind': 'after' if is_after else 'within', 'ms': ms, 'of': of, 'measured': ms_at - times[of]}
                           for is_after, ms, of in line.bounds]
        entries[at], unfilled = entry, at + 1
    entries[unfilled:] = [gap] * (len(log) - unfilled)
    return entries


def line_ids(entries):
    """For each log line, the ids in the narration of the expected line it matched:
    none in a `...` gap, or if no alternative matched."""
    return [ids_in(e['narration']) if e and not e['gap'] else [] for e in entries]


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


def expand(text):
    """The ids of a `Verifies:` list, each range ("P1 to P5") given as all its ids."""
    def every(m):
        return ' '.join(f'{m[1]}{n}' for n in range(int(m[2]), int(m[3]) + 1))
    return ids_in(RANGE.sub(every, text))


def tags(path, marker):
    """(line number, ids, level) of each `marker` tag in a file: a tag goes on over the
    next comment lines while it ends with a comma, and ids in parentheses are notes.
    The level is 'unit' when the next line of code declares a package, package body
    or subprogram, and 'precise' otherwise: a branch, a statement, a contract case
    (player traceability, Q12)."""
    lines = path.read_text(encoding='utf-8').splitlines()
    for number, raw in enumerate(lines, 1):
        if marker not in raw:
            continue
        text = raw.split(marker, 1)[1].strip()
        follow = number
        while text.endswith(',') and follow < len(lines):
            text += ' ' + COMMENT.sub('', lines[follow]).strip()
            follow += 1
        code = next((line for line in lines[follow:] if line.strip() and not COMMENT.match(line)), '')
        yield number, ids_in(re.sub(r'\([^)]*\)', '', text)), 'unit' if UNIT.match(code) else 'precise'


def id_index(root):
    """Where each id lives: its SPEC.md (or TEST.md) row, its TLA+ actions
    (`\\* Implements:`), its Ada code (`Implements:`), its SPARK proofs (`Verifies:` in
    ada/src/, Q11) and its AUnit tests (`Verifies:` in ada/tests/src/), as [path, line]
    pairs relative to `root`, each tag's pair followed by its level (`tags`)."""
    index = {}

    def add(kind, path, number, found, *level):
        for i in found:
            entry = index.setdefault(i, {'spec': [], 'tla': [], 'ada': [], 'proof': [], 'aunit': []})
            entry[kind].append([path.relative_to(root).as_posix(), number, *level])

    for doc in (root / 'SPEC.md', root / 'TEST.md'):
        for number, raw in enumerate(doc.read_text(encoding='utf-8').splitlines(), 1):
            add('spec', doc, number, [i for m in SPEC_ROW.findall(raw) for i in m if i])
    ada = sorted((root / 'ada' / 'src').rglob('*.ad[sb]'))
    sources = [('tla', [root / 'model' / 'LiftBridge.tla'], 'Implements:'),
               ('ada', ada, 'Implements:'), ('proof', ada, 'Verifies:'),
               ('aunit', sorted((root / 'ada' / 'tests' / 'src').rglob('*.ad[sb]')), 'Verifies:')]
    for kind, paths, marker in sources:
        for path in paths:
            for number, found, level in tags(path, marker):
                add(kind, path, number, found, level)
    return index


def code_lines(path, language):
    """The non-blank, non-comment lines of a controller's file in `language` (Q23):
    Ada's `--` comments; Java's and Rust's `//` and `/* */` comments, doc comments
    included. A Rust file ends at its inline test module (`#[cfg(test)]`), which
    tests the controller and is not part of it. A line with code before or after a
    comment counts."""
    count, in_block = 0, False
    for raw in path.read_text(encoding='utf-8').splitlines():
        rest = raw.strip()
        if language == 'ada':
            count += bool(rest) and not rest.startswith('--')
            continue
        if language == 'rust' and TEST_MODULE.match(raw):
            break
        code = False
        while rest and not code:
            if in_block:
                end = rest.find('*/')
                rest, in_block = ('', True) if end < 0 else (rest[end + 2:].strip(), False)
            elif rest.startswith('//'):
                rest = ''
            elif rest.startswith('/*'):
                rest, in_block = rest[2:], True
            else:
                code = True
        count += code
    return count


def cited_paths(index):
    """Every path an id index cites, each once, in order of first citation."""
    return list(dict.fromkeys(spot[0] for entry in index.values() for spots in entry.values() for spot in spots))


def scenario_paths(root):
    """TEST.md, then each scenario file and its expected log, in number order, relative
    to `root`: the files the drawer opens from a run's header (player traceability, Q10)."""
    return ['TEST.md'] + [f'scenarios/{name}{suffix}' for name in scenario_names(root / 'scenarios') for suffix in ('.txt', EXPECTED)]


def copy_sources(root, paths, out):
    """Copy each path, relative to `root`, into `out` at the same path, so the source
    panel shows the captured text offline (Source panel, Q1, Q8). `out` is cleared
    first, so a file no longer cited does not linger."""
    if out.exists():
        shutil.rmtree(out)
    for path in paths:
        (out / path).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(root / path, out / path)


def capture(scenarios, actuals, out, sha, date, implementation):
    """Write the snapshot of `actuals`, the actual logs of `implementation` ('ada',
    'java' or 'rust'), into `out`, and return the reverse index: for
    each id, every captured line that exercises it, as [scenario, run file, step], step
    1 being the log's first line (player traceability, Q3). An expected log with no
    actual log raises FileNotFoundError, so a capture is never partial."""
    out.mkdir(parents=True, exist_ok=True)
    index, exercised = [], {}
    for name in scenario_names(scenarios):
        expected = scenarios / (name + EXPECTED)
        runs = []
        for path in run_files(actuals, name):
            trace, safety = verdicts(expected, path)
            log = tracecheck.read_actual(path)
            shutil.copyfile(path, out / path.name)
            expected_lines = matched_lines(expected, log, trace['matched'])
            ids = line_ids(expected_lines)
            for step, found in enumerate(ids, 1):
                for i in found:
                    exercised.setdefault(i, []).append([name, path.name, step])
            runs.append({'file': path.name, 'lines': [list(line) for line in log],
                         'ids': ids, 'expected': expected_lines,
                         'tracecheck': trace, 'safetycheck': safety})
        listed = verifies(expected)
        scenario = {'name': name, 'sha': sha, 'date': date, 'implementation': implementation,
                    'verifies': listed, 'verifies_ids': expand(listed),
                    'alternatives': len(tracecheck.read_expected(expected)), 'runs': runs}
        (out / f'{name}.json').write_text(json.dumps(scenario, indent=1) + '\n', encoding='utf-8')
        traced = all(r['tracecheck']['matched'] for r in runs)
        safe = not any(r['safetycheck'] for r in runs)
        index.append({'name': name, 'runs': len(runs), 'passed': traced and safe,
                      'tracecheck': traced, 'safetycheck': safe})
    text = json.dumps({'sha': sha, 'date': date, 'implementation': implementation, 'scenarios': index}, indent=1) + '\n'
    (out / 'index.json').write_text(text, encoding='utf-8')
    return exercised


class CaptureError(Exception):
    """A capture refused: its message says why and what to do."""


def run_inputs(language):
    """What a language's run reads, relative to the repository: its folder and the
    shared folders (TEST.md, section 3.2)."""
    return [language.name, 'scenarios', 'tracecheck', 'safetycheck', 'scenariocheck']


def run_language(language, root=ROOT):
    """Run the one command of `language` in its folder and stamp the run in
    `<folder>/target/STAMP`, build output that no tracked file holds (Q7): the commit
    SHA it ran at, the command, its exit status (the first failure stops the rest, as
    `&&` does) and when it started and finished, which bound its actual logs' times.
    A run on uncommitted inputs is refused, so the SHA names what ran."""
    changed = uncommitted(run_inputs(language), root)
    if changed:
        raise CaptureError(f'{language.name}: uncommitted changes; commit them first:\n{changed}')
    sha = git('rev-parse', 'HEAD', root=root)
    folder = root / language.name
    started, code = time.time(), 0
    for argv in language.commands:
        code = subprocess.run(list(argv), cwd=str(folder), check=False).returncode
        if code:
            break
    finished = time.time()
    if git('rev-parse', 'HEAD', root=root) != sha:
        raise CaptureError(f'{language.name}: HEAD moved during the run; run it again')
    stamp = {'sha': sha, 'command': command_text(language), 'exit': code, 'started': started, 'finished': finished}
    (folder / 'target').mkdir(parents=True, exist_ok=True)
    (folder / 'target' / STAMP).write_text(json.dumps(stamp, indent=1) + '\n', encoding='utf-8')
    return stamp


def actuals_of(language, root=ROOT):
    return root / language.name / 'target' / 'scenarios'


def read_stamps(root, languages):
    """The one commit SHA of the stamped runs of `languages`, and each one's stamp
    (`run_language`). Refused: a language with no stamp, a mix of commit SHAs (Q7), a
    run with no actual log, and an actual log whose time is outside its run, written
    by some other run (a second of slack for the file system's clock)."""
    stamps = {}
    for language in languages:
        path = root / language.name / 'target' / STAMP
        if not path.exists():
            raise CaptureError(f'{language.name}: no stamped run ({path}); '
                               f'run `python3 site/capture.py --run {language.name}`')
        stamp = stamps[language.name] = json.loads(path.read_text(encoding='utf-8'))
        logs = sorted(actuals_of(language, root).glob('*' + ACTUAL))
        if not logs:
            raise CaptureError(f'{language.name}: no *{ACTUAL} files in {actuals_of(language, root)}')
        stale = [p.name for p in logs
                 if not stamp['started'] - CLOCK_SLACK <= p.stat().st_mtime <= stamp['finished'] + CLOCK_SLACK]
        if stale:
            raise CaptureError(f'{language.name}: not written by the stamped run: {", ".join(stale)}; '
                               f'run `python3 site/capture.py --run {language.name}`')
    shas = sorted({stamp['sha'] for stamp in stamps.values()})
    if len(shas) > 1:
        each = ', '.join(f'{name} {stamp["sha"]}' for name, stamp in stamps.items())
        raise CaptureError(f'a mix of commit SHAs ({each}); run them all again at one commit '
                           '(`python3 site/capture.py --run`)')
    return shas[0], stamps


def clear_runs(folder):
    """Remove the captured runs in `folder`, so a stale run of a renamed scenario does
    not survive; keep its subfolders and model.json (capture_model.py, tlctrace.py)."""
    for old in folder.glob('*'):
        if old.is_file() and old.name != 'model.json':
            old.unlink()


def utc_date(seconds):
    return datetime.datetime.fromtimestamp(seconds, datetime.timezone.utc).strftime('%Y-%m-%d')


def capture_all(root, languages, out, head=None):
    """Capture the stamped run of each of `languages` at their one commit SHA
    (`read_stamps`) into its folder of `out` (`Language.out`), and write
    `out/summary.json`, the summary table's numbers (Q23): per language, in order, its
    folder, the date of its run, its one command with what it checks and its exit
    status, how many scenarios passed tracecheck, safetycheck and both, how many runs,
    and its decision-function lines, per controller file. Nothing is written if the
    stamps are refused, if their SHA is not `head` when given, or if a language has
    no actual log for an expected log. Returns the SHA and each language's reverse
    index (`capture`); `ids.json` keeps Ada's."""
    sha, stamps = read_stamps(root, languages)
    if head is not None and sha != head:
        raise CaptureError(f'the runs are at {sha}, but HEAD is {head}; run them again at HEAD '
                           '(`python3 site/capture.py --run`)')
    for language in languages:
        missing = [name for name in scenario_names(root / 'scenarios')
                   if not all(p.exists() for p in run_files(actuals_of(language, root), name))]
        if missing:
            raise CaptureError(f'{language.name}: no actual log for {", ".join(missing)}')
    rows, exercised = [], {}
    for language in languages:
        folder, stamp = out / language.out, stamps[language.name]
        folder.mkdir(parents=True, exist_ok=True)
        clear_runs(folder)
        date = utc_date(stamp['finished'])
        exercised[language.name] = capture(root / 'scenarios', actuals_of(language, root), folder,
                                           sha, date, language.name)
        scenarios = json.loads((folder / 'index.json').read_text(encoding='utf-8'))['scenarios']
        files = [[path, code_lines(root / path, language.name)] for path in language.controllers]
        rows.append({
            'name': language.name, 'dir': language.out + '/' if language.out else '', 'date': date,
            'command': {'text': command_text(language), 'exit': stamp['exit'], 'checks': list(language.checks)},
            'scenarios': {'total': len(scenarios), **{key: sum(s[key] for s in scenarios)
                                                      for key in ('tracecheck', 'safetycheck', 'passed')}},
            'runs': sum(s['runs'] for s in scenarios),
            'decision_lines': {'total': sum(n for _, n in files), 'files': files}})
    newest = utc_date(max(stamp['finished'] for stamp in stamps.values()))
    summary = {'sha': sha, 'date': newest, 'implementations': rows}
    (out / 'summary.json').write_text(json.dumps(summary, indent=1) + '\n', encoding='utf-8')
    return sha, exercised


def head_sha():
    return git('rev-parse', 'HEAD')


def git(*args, root=ROOT):
    return subprocess.run(['git', '-C', str(root), *args], check=True,
                          capture_output=True, text=True).stdout.strip()


def uncommitted(paths, root=ROOT):
    """`git status --porcelain` of `paths`, empty when they are committed. No paths
    gives nothing: git given no path would report the whole tree."""
    return git('status', '--porcelain', '--', *paths, root=root) if paths else ''


def chosen(names):
    """The languages `--run` names, all three if it names none; an unknown name is refused."""
    unknown = sorted(set(names) - {language.name for language in LANGUAGES})
    if unknown:
        raise CaptureError(f'--run: unknown language {", ".join(unknown)}; choose from ada, java, rust')
    return [language for language in LANGUAGES if not names or language.name in names]


def main(argv=None):
    parser = argparse.ArgumentParser(description='Capture the Ada, Java and Rust runs into site/runs/.')
    parser.add_argument('--run', nargs='*', metavar='LANGUAGE',
                        help="first run each one command (all three if none is named) and stamp it with HEAD's SHA")
    args = parser.parse_args(argv)
    out = Path(__file__).resolve().parent / 'runs'
    try:
        for language in chosen(args.run) if args.run is not None else []:
            print(f'{language.name}: running `{command_text(language)}` in {language.name}/', flush=True)
            stamp = run_language(language)
            print(f'{language.name}: exit status {stamp["exit"]} at {stamp["sha"][:7]}', flush=True)
        index = id_index(ROOT)
        sources = list(dict.fromkeys(cited_paths(index) + scenario_paths(ROOT)))
        counted = [path for language in LANGUAGES for path in language.controllers]
        if uncommitted(sources + counted):  # the copies and the counts must be the files at the captured SHA
            raise CaptureError('cited sources, scenario files or controllers have uncommitted changes; commit them first')
        sha, exercised = capture_all(ROOT, LANGUAGES, out, head=head_sha())
    except CaptureError as error:
        print(f'ERROR {error}', file=sys.stderr)
        return 2
    ids = {'base': f'{REPO}/blob/{sha}/', 'ids': index, 'lines': exercised['ada']}
    (out / 'ids.json').write_text(json.dumps(ids, indent=1) + '\n', encoding='utf-8')
    copy_sources(ROOT, sources, out / 'src')
    summary = json.loads((out / 'summary.json').read_text(encoding='utf-8'))
    for row in summary['implementations']:
        counts = row['scenarios']
        print(f"{row['name']}: {counts['passed']} of {counts['total']} scenarios pass "
              f"(tracecheck {counts['tracecheck']}, safetycheck {counts['safetycheck']}), "
              f"`{row['command']['text']}` exit status {row['command']['exit']}, "
              f"{row['decision_lines']['total']} decision-function lines")
    print(f'captured at {sha[:7]} ({summary["date"]}) into {out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
