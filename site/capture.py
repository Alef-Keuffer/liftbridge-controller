#!/usr/bin/env python3
"""capture: copies the Ada, Java and Rust actual logs into the showcase, with their verdicts.

    python3 site/capture.py --run [LANGUAGE ...]   # run the one commands, stamp them, capture
    python3 site/capture.py                        # capture the stamped runs as they are

`--run` runs each named language's one command (TEST.md, section 3.2: `alr test`,
`mvn verify`, `cargo test && cargo clippy ...`) in its folder, all three if none
is named, and stamps each run with the commit SHA it ran at (capture_run.py). The
capture, with or without `--run`, refuses a language with no stamped run, a mix of
commit SHAs, and an actual log written outside its stamped run (Q7). It also refuses
a SHA that is neither HEAD nor an ancestor of it, and a SHA before which the runs'
inputs (ada/, java/, rust/, scenarios/, tracecheck/, safetycheck/, scenariocheck/)
or the files it copies and cites changed, committed or not; a later commit elsewhere,
such as a change to site/, keeps the runs, so they need not run again. The snapshot
and every permalink are pinned to the runs' SHA. It reads every `<name>.expected.txt`
in scenarios/ and each language's actual logs in `<language>/target/scenarios/`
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
to that SHA: its SPEC.md row, its TLA+ actions, and the `Implements:` and
`Verifies:` tags of Ada (SPARK proofs apart from AUnit tests), Java and Rust (Q8),
each tag marked unit-level or precise, and leaves out every id SPEC.md or TEST.md
says is withdrawn; it also lists the lines of Ada's runs that
exercise each id. `summary.json` counts each language's tags (Q23). Every file it cites, and each scenario file, its expected
log and TEST.md, is copied into site/runs/src/<path> for the source panel. Only
the Python standard library is used.
"""

import argparse
import datetime
import re
import shutil
import sys
from pathlib import Path
from typing import NamedTuple, Tuple

from capture_run import (ACTUAL, ROOT, CaptureError, actuals_of, command_text, read_stamps, run_inputs,
                         run_language, unchanged_since, write_json)
from capture_run import head_sha, uncommitted  # noqa: F401  (capture_model.py, serve.py and tlctrace.py use them)

sys.path[:0] = [str(ROOT / 'tracecheck'), str(ROOT / 'safetycheck')]
import safetycheck  # noqa: E402
import tracecheck  # noqa: E402

EXPECTED = '.expected.txt'
REPO = 'https://github.com/Alef-Keuffer/liftbridge-controller'  # where the permalinks point
ID = re.compile(r'\b(?:AS|[JAEPCXTDSM])\d+\b')  # the id kinds of SPEC.md and TEST.md
SPEC_ROW = re.compile(r'^\|\s*((?:AS|[A-Z])\d+)\s*\||:\s(T\d+)\b')  # a table row, or a transition in a figure
# A withdrawn id: its table row says "Withdrawn" ("| P7 | — | Withdrawn (...)"), or the text
# says it is ("T21 is withdrawn").
WITHDRAWN = re.compile(r'^\|\s*((?:AS|[A-Z])\d+)\s*\|[^|]*\|\s*Withdrawn\b|\b((?:AS|[A-Z])\d+)`? is withdrawn\b')
# "P1 to P5" in a `Verifies:` list, or "S1–S3" (an en dash) in a Java tag
RANGE = re.compile(r'\b(AS|[JAEPCXTDSM])(\d+)(?: to |\s*–\s*)\1(\d+)\b')
# An Ada unit's declaration: a package, package body or subprogram.
ADA_UNIT = re.compile(r'^\s*(?:(?:not\s+)?overriding\s+)?(?:generic|package|procedure|function)\b')
# A Java type or method declaration, its parts named. A statement is not one.
JAVA_ACCESS = r'(?:public|protected|private)'
JAVA_MODIFIERS = r'(?:(?:static|final|abstract|sealed|non-sealed|strictfp|synchronized|native|default)\s+)*'
JAVA_CLASS_LIKE = r'(?:class|interface|enum|record|@interface)\b'  # a class, interface, enum, record or annotation type
# A type, its type arguments and array brackets; not a statement's keyword (`return x(`, `new X(`).
JAVA_TYPE = r'(?!(?:return|new|throw|yield|case|else|assert)\b)[\w$.]+(?:<[^=;()]*>)?(?:\[\])*'
JAVA_METHOD = rf'(?:<[^>]*>\s+)?{JAVA_TYPE}\s+\w+\s*\('  # its type parameters, its type, its name and "("
JAVA_CONSTRUCTOR = rf'{JAVA_ACCESS}\s+{JAVA_MODIFIERS}\w+\s*\('  # an access modifier (no type), its name and "("
JAVA_UNIT = re.compile(rf'^\s*(?:{JAVA_CONSTRUCTOR}|(?:{JAVA_ACCESS}\s+)?{JAVA_MODIFIERS}(?:{JAVA_CLASS_LIKE}|{JAVA_METHOD}))')
# A Rust item: a function, module, impl, struct, enum, trait, type or macro.
RUST_UNIT = re.compile(r'^\s*(?:pub(?:\([^)]*\))?\s+)?(?:(?:const|async|unsafe|default|extern(?:\s+"[^"]*")?)\s+)*'
                       r'(?:fn|mod|impl|struct|enum|trait|type|union|macro_rules!)\b')
NOTHING = re.compile(r'(?!)')  # matches no line


class Syntax(NamedTuple):
    """How a language writes its comments and units: the one description from which
    both line counting (`code_lines`) and tag reading (`tags`) work, so they cannot drift."""
    line_comment: str  # what starts a comment that runs to the end of the line
    block_comment: Tuple[str, ...]  # what opens and closes a block comment, or () if it has none
    unit: 're.Pattern[str]'  # a unit's declaration, the code a unit-level tag annotates
    annotation: 're.Pattern[str]' = NOTHING  # a line between a tag and its code: an annotation, an attribute

    @property
    def comment(self):
        """A comment line, which a tag goes on over: one that starts with the line comment,
        opens a block comment, or goes on inside one (a ` * ` line, as in a javadoc)."""
        starts = (self.line_comment,) + ((self.block_comment[0], '*') if self.block_comment else ())
        return re.compile(r'^\s*(?:' + '|'.join(map(re.escape, starts)) + ')')


ADA = Syntax('--', (), ADA_UNIT)
TLA = Syntax('\\*', ('(*', '*)'), NOTHING)  # a TLA+ action is no unit: each of its tags is precise
JAVA = Syntax('//', ('/*', '*/'), JAVA_UNIT, re.compile(r'^\s*@(?!interface\b)\w'))
RUST = Syntax('//', ('/*', '*/'), RUST_UNIT, re.compile(r'^\s*#!?\['))


IMPLEMENTS, VERIFIES = 'Implements:', 'Verifies:'  # the two tag markers (AGENTS.md, Traceability)


class Tag(NamedTuple):
    """One kind of traceability tag a language carries (Q8)."""
    kind: str  # its kind in ids.json
    label: str  # what the popover and the trace page call it
    marker: str  # IMPLEMENTS or VERIFIES
    globs: Tuple[str, ...]  # the files that carry it


class Language(NamedTuple):
    """One implementation, as the capture sees it (Q7, Q8, Q23)."""
    name: str  # its folder, and the language the snapshot names: 'ada', 'java' or 'rust'
    label: str  # 'Ada', 'Java' or 'Rust': the key Kind.language and sideBySide match on (the pages name it by languageName)
    out: str  # its folder under site/runs/: Ada's runs stay at the top, where the player reads them
    commands: Tuple[Tuple[str, ...], ...]  # its one command (TEST.md, section 3.2), run in its folder
    checks: Tuple[str, ...]  # what the one command checks, for the summary table, in TEST.md's words (section 3.2)
    controllers: Tuple[str, ...]  # the files of its road, river and span controllers
    syntax: Syntax  # its comments and units
    tests_start: str  # a line that starts with it starts the file's inline tests ('' if none)
    tags: Tuple[Tag, ...] = ()  # its traceability tags (Q8)


ADA_SOURCES, JAVA_SOURCES = ('ada/src/**/*.ad[sb]',), ('java/src/**/*.java',)
RUST_SOURCES = ('rust/src/**/*.rs', 'rust/tests/**/*.rs')
LANGUAGES = (
    Language('ada', 'Ada', '', (('alr', 'test'),),
             ('GNAT warnings as errors', 'AUnit unit tests', 'per-run scenario processes', 'proves every SPARK unit',
              'scenariocheck'),
             tuple(f'ada/src/system/{unit}_controller.{ext}' for unit in ('road', 'river', 'span')
                   for ext in ('ads', 'adb')),
             ADA, '',
             # A `Verifies:` tag in ada/src/ is a SPARK proof (Q11), in ada/tests/src/ an AUnit test.
             (Tag('ada', 'Ada', IMPLEMENTS, ADA_SOURCES), Tag('proof', 'SPARK proof', VERIFIES, ADA_SOURCES),
              Tag('aunit', 'AUnit', VERIFIES, ('ada/tests/src/**/*.ad[sb]',)))),
    Language('java', 'Java', 'java', (('mvn', 'verify'),),
             ('JUnit 5', 'compiler warnings as errors', 'SpotBugs', 'scenariocheck'),
             tuple(f'java/src/main/java/liftbridge/{unit}Controller.java' for unit in ('Road', 'River', 'Span')),
             JAVA, '',
             (Tag('java', 'Java', IMPLEMENTS, JAVA_SOURCES), Tag('junit', 'JUnit', VERIFIES, JAVA_SOURCES))),
    Language('rust', 'Rust', 'rust', (('cargo', 'test'), ('cargo', 'clippy', '--all-targets', '--', '-D', 'warnings')),
             ('every test', 'Clippy --all-targets -- -D warnings', 'scenariocheck'),
             tuple(f'rust/src/{unit}_controller.rs' for unit in ('road', 'river', 'span')),
             RUST, '#[cfg(test)]',
             (Tag('rust', 'Rust', IMPLEMENTS, RUST_SOURCES), Tag('rust_test', 'Rust tests', VERIFIES, RUST_SOURCES))),
)


class Kind(NamedTuple):
    """A kind of location in ids.json, which ids.json lists so the pages keep no list of their own (Q8)."""
    key: str  # its key in each id's entry
    label: str  # what the popover and the trace page call it
    language: str  # the popover groups an id's locations by it: SPEC.md and TLA+ are each their own


# The kinds of ids.json, in the popover's order: SPEC.md, the model, then each language's tags.
KINDS = (Kind('spec', 'SPEC.md', 'SPEC.md'), Kind('tla', 'TLA+', 'TLA+')) + tuple(
    Kind(tag.kind, tag.label, language.label) for language in LANGUAGES for tag in language.tags)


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
    """The ids of a `Verifies:` list or a tag, each range ("P1 to P5", "S1–S3") given as all its ids."""
    def every(m):
        return ' '.join(f'{m[1]}{n}' for n in range(int(m[2]), int(m[3]) + 1))
    return ids_in(RANGE.sub(every, text))


def tags(path, marker, syntax):
    """(line number, ids, level) of each `marker` tag in a file written in `syntax` (a
    `Syntax`): a tag goes on over the next comment lines while it ends with a comma, ids
    in parentheses are notes, and a range ("S1–S3") gives all its ids. The level is
    'unit' when the next line of code (an annotation line, such as Java's `@Test` or
    Rust's `#[test]`, skipped) declares a unit (an Ada package, package body or
    subprogram; a Java class or method; a Rust item), and 'precise' otherwise: a branch, a statement, a contract case
    (player traceability, Q12; site for grading, Q8)."""
    lines = path.read_text(encoding='utf-8').splitlines()
    comment = syntax.comment
    for number, raw in enumerate(lines, 1):
        if marker not in raw:
            continue
        text = raw.split(marker, 1)[1].strip()
        follow = number
        while text.endswith(',') and follow < len(lines):
            text += ' ' + comment.sub('', lines[follow]).strip()
            follow += 1
        code = next((line for line in lines[follow:] if line.strip() and not comment.match(line)
                     and not syntax.annotation.match(line)), '')
        yield number, expand(re.sub(r'\([^)]*\)', '', text)), 'unit' if syntax.unit.match(code) else 'precise'


def language_tags(root, language):
    """(kind, path, line number, ids, level) of each tag of `language` (a `Language`)
    under `root`, kind by kind, each kind's files in path order (Q8)."""
    for tag in language.tags:
        for path in sorted({path for glob in tag.globs for path in root.glob(glob)}):
            for number, found, level in tags(path, tag.marker, language.syntax):
                yield tag.kind, path, number, found, level


def tag_counts(root, language):
    """How many `Implements:` and `Verifies:` tags `language` carries, and how many of
    each kind (Q23): a tag continued over several lines counts once."""
    kinds = dict.fromkeys((tag.kind for tag in language.tags), 0)
    for kind, *_ in language_tags(root, language):
        kinds[kind] += 1

    def total(marker):
        return sum(kinds[tag.kind] for tag in language.tags if tag.marker == marker)
    return {'implements': total(IMPLEMENTS), 'verifies': total(VERIFIES), 'kinds': kinds}


def id_index(root):
    """Where each id lives: its SPEC.md (or TEST.md) row, its TLA+ actions
    (`\\* Implements:`), and each language's tags (`Language.tags`): Ada's code
    (`Implements:`), SPARK proofs (`Verifies:` in ada/src/, Q11) and AUnit tests
    (`Verifies:` in ada/tests/src/); Java's code and JUnit tests; Rust's code and tests
    (Q8). Each is a list of [path, line] pairs relative to `root`, each tag's pair
    followed by its level (`tags`), under its kind (`KINDS`). An id SPEC.md or TEST.md
    withdraws (`WITHDRAWN`) is no id of the specification and is left out (Q10)."""
    index = {}

    def add(kind, path, number, found, *level):
        for i in found:
            entry = index.setdefault(i, {k.key: [] for k in KINDS})
            entry[kind].append([path.relative_to(root).as_posix(), number, *level])

    withdrawn = set()
    for doc in (root / 'SPEC.md', root / 'TEST.md'):
        for number, raw in enumerate(doc.read_text(encoding='utf-8').splitlines(), 1):
            withdrawn.update(i for m in WITHDRAWN.findall(raw) for i in m if i)
            add('spec', doc, number, [i for m in SPEC_ROW.findall(raw) for i in m if i])
    tla = root / 'model' / 'LiftBridge.tla'
    for number, found, level in tags(tla, IMPLEMENTS, TLA):
        add('tla', tla, number, found, level)
    for language in LANGUAGES:
        for kind, path, number, found, level in language_tags(root, language):
            add(kind, path, number, found, level)
    return {i: entry for i, entry in index.items() if i not in withdrawn}


def code_lines(path, language):
    """The non-blank, non-comment lines of a controller's file in `language` (Q23),
    a `Language`: no line or block comment of its own (its `Syntax`: Ada's `--`; Java's
    and Rust's `//` and `/* */`, doc comments included). A file ends at its inline tests
    (`tests_start`: Rust's `#[cfg(test)]` module), which test the controller and are
    not part of it. A line with code before or after a comment counts."""
    syntax = language.syntax
    opens, closes = syntax.block_comment or (None, None)
    count, in_block = 0, False
    for raw in path.read_text(encoding='utf-8').splitlines():
        if language.tests_start and raw.startswith(language.tests_start):
            break
        rest, code = raw.strip(), False
        while rest and not code:
            if in_block:
                end = rest.find(closes)
                rest, in_block = ('', True) if end < 0 else (rest[end + len(closes):].strip(), False)
            elif rest.startswith(syntax.line_comment):
                rest = ''
            elif opens and rest.startswith(opens):
                rest, in_block = rest[len(opens):], True
            else:
                code = True
        count += code
    return count


def ids_json(sha, index, lines):
    """ids.json: the permalinks' base, pinned to `sha`; its kinds (`KINDS`), each with its
    label and language, in the popover's order; where each id lives (`id_index`); and the
    lines of Ada's runs that exercise each id (`capture`)."""
    return {'base': f'{REPO}/blob/{sha}/', 'kinds': [k._asdict() for k in KINDS], 'ids': index, 'lines': lines}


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


def capture(scenarios, actuals, out, sha, date, language):
    """Write the snapshot of `actuals`, the actual logs of `language` (a `Language`),
    into `out`, and return the scenarios its `index.json` lists and the reverse index:
    for each id, every captured line that exercises it, as [scenario, run file, step],
    step 1 being the log's first line (player traceability, Q3). An expected log with
    no actual log raises FileNotFoundError, so a capture is never partial."""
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
        write_json(out / f'{name}.json', {'name': name, 'sha': sha, 'date': date, 'implementation': language.name,
                                          'verifies': listed, 'verifies_ids': expand(listed),
                                          'alternatives': len(tracecheck.read_expected(expected)), 'runs': runs})
        traced = all(r['tracecheck']['matched'] for r in runs)
        safe = not any(r['safetycheck'] for r in runs)
        index.append({'name': name, 'runs': len(runs), 'passed': traced and safe,
                      'tracecheck': traced, 'safetycheck': safe})
    write_json(out / 'index.json', {'sha': sha, 'date': date, 'implementation': language.name, 'scenarios': index})
    return index, exercised


def clear_runs(folder):
    """Remove the captured runs in `folder`, so a stale run of a renamed scenario does
    not survive; keep its subfolders and model.json (capture_model.py, tlctrace.py)."""
    for old in folder.glob('*'):
        if old.is_file() and old.name != 'model.json':
            old.unlink()


def utc_date(seconds):
    """The UTC date, as YYYY-MM-DD, of a time in seconds since the epoch: a run's date."""
    return datetime.datetime.fromtimestamp(seconds, datetime.timezone.utc).strftime('%Y-%m-%d')


def capture_all(root, languages, out, cited=None):
    """Capture the stamped run of each of `languages` at their one commit SHA
    (`read_stamps`) into its folder of `out` (`Language.out`), and write
    `out/summary.json`, the summary table's numbers (Q23): per language, in order, its
    folder, the date of its run, its one command with what it checks and its exit
    status, how many scenarios passed tracecheck, safetycheck and both, how many runs,
    its decision-function lines, per controller file, and its tag counts
    (`tag_counts`). Nothing is written if the stamps are refused, or if a language
    has no actual log for an expected log. Given
    `cited` (paths relative to `root` that the snapshot copies or links to), nothing
    is written either unless the runs' SHA is HEAD or an ancestor with no change since
    to the runs' inputs (`run_inputs`) or to `cited`, committed or not
    (`unchanged_since`); None skips that check, for a folder with no repository.
    Returns the SHA, each language's reverse index (`capture`), of which `ids.json`
    keeps Ada's, and the summary it wrote."""
    sha, stamps = read_stamps(root, languages)
    if cited is not None:
        inputs = [path for language in languages for path in run_inputs(language)]
        unchanged_since(sha, list(dict.fromkeys(inputs + list(cited))), root)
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
        scenarios, exercised[language.name] = capture(root / 'scenarios', actuals_of(language, root), folder,
                                                      sha, date, language)
        files = [[path, code_lines(root / path, language)] for path in language.controllers]
        rows.append({
            'name': language.name, 'dir': language.out + '/' if language.out else '', 'date': date,
            'command': {'text': command_text(language), 'exit': stamp['exit'], 'checks': list(language.checks)},
            'scenarios': {'total': len(scenarios), **{key: sum(s[key] for s in scenarios)
                                                      for key in ('tracecheck', 'safetycheck', 'passed')}},
            'runs': sum(s['runs'] for s in scenarios),
            'decision_lines': {'total': sum(n for _, n in files), 'files': files},
            'tags': tag_counts(root, language)})
    newest = utc_date(max(stamp['finished'] for stamp in stamps.values()))
    summary = {'sha': sha, 'date': newest, 'implementations': rows}
    write_json(out / 'summary.json', summary)
    return sha, exercised, summary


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
        # The copies, the counts and the permalinks must be the files at the runs' SHA.
        sha, exercised, summary = capture_all(ROOT, LANGUAGES, out, cited=sources + counted)
    except CaptureError as error:
        print(f'ERROR {error}', file=sys.stderr)
        return 2
    write_json(out / 'ids.json', ids_json(sha, index, exercised['ada']))
    copy_sources(ROOT, sources, out / 'src')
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
