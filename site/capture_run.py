"""capture_run: runs a language's one command and stamps the run, for capture.py (Q7).

`run_language` runs the one command (TEST.md, section 3.2) in the language's folder
and stamps the run in `<language>/target/showcase-run.json`, build output no tracked
file holds: the commit SHA it ran at, the command, its exit status, and its start and
end times. `read_stamps` gives the one commit SHA of the stamped runs, and refuses a
language with no stamp, a mix of commit SHAs, and an actual log written outside its
stamped run. Only the Python standard library is used.
"""

import json
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ACTUAL = '.actual.txt'
STAMP = 'showcase-run.json'  # a run's stamp, in <language>/target/
CLOCK_SLACK = 1.0  # seconds: a file's time may lag the clock the stamp reads
RERUN = 'python3 site/capture.py --run'  # what to run when a stamp is refused, with or without a language


class CaptureError(Exception):
    """A capture refused: its message says why and what to do."""


def write_json(path, obj):
    """Write `obj` to `path` as JSON, one space of indent, ending with a newline."""
    path.write_text(json.dumps(obj, indent=1) + '\n', encoding='utf-8')


def git(*args, root=ROOT):
    return subprocess.run(['git', '-C', str(root), *args], check=True,
                          capture_output=True, text=True).stdout.strip()


def head_sha(root=ROOT):
    return git('rev-parse', 'HEAD', root=root)


def uncommitted(paths, root=ROOT):
    """`git status --porcelain` of `paths`, empty when they are committed. No paths
    gives nothing: git given no path would report the whole tree."""
    return git('status', '--porcelain', '--', *paths, root=root) if paths else ''


def command_text(language):
    """The one command as TEST.md writes it."""
    return ' && '.join(' '.join(argv) for argv in language.commands)


def target(language, root=ROOT):
    """A language's build output folder, `<folder>/target/`, which no tracked file holds."""
    return root / language.name / 'target'


def actuals_of(language, root=ROOT):
    """Where a language's one command writes its actual logs: `<folder>/target/scenarios/`."""
    return target(language, root) / 'scenarios'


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
    sha = head_sha(root)
    started, code = time.time(), 0
    for argv in language.commands:
        code = subprocess.run(list(argv), cwd=str(root / language.name), check=False).returncode
        if code:
            break
    finished = time.time()
    if head_sha(root) != sha:
        raise CaptureError(f'{language.name}: HEAD moved during the run; run it again')
    stamp = {'sha': sha, 'command': command_text(language), 'exit': code, 'started': started, 'finished': finished}
    target(language, root).mkdir(parents=True, exist_ok=True)
    write_json(target(language, root) / STAMP, stamp)
    return stamp


def read_stamps(root, languages):
    """The one commit SHA of the stamped runs of `languages`, and each one's stamp
    (`run_language`). Refused: a language with no stamp, a mix of commit SHAs (Q7), a
    run with no actual log, and an actual log whose time is outside its run, written
    by some other run (a second of slack for the file system's clock)."""
    stamps = {}
    for language in languages:
        path = target(language, root) / STAMP
        if not path.exists():
            raise CaptureError(f'{language.name}: no stamped run ({path}); run `{RERUN} {language.name}`')
        stamp = stamps[language.name] = json.loads(path.read_text(encoding='utf-8'))
        logs = sorted(actuals_of(language, root).glob('*' + ACTUAL))
        if not logs:
            raise CaptureError(f'{language.name}: no *{ACTUAL} files in {actuals_of(language, root)}')
        stale = [p.name for p in logs
                 if not stamp['started'] - CLOCK_SLACK <= p.stat().st_mtime <= stamp['finished'] + CLOCK_SLACK]
        if stale:
            raise CaptureError(f'{language.name}: not written by the stamped run: {", ".join(stale)}; '
                               f'run `{RERUN} {language.name}`')
    shas = sorted({stamp['sha'] for stamp in stamps.values()})
    if len(shas) > 1:
        each = ', '.join(f'{name} {stamp["sha"]}' for name, stamp in stamps.items())
        raise CaptureError(f'a mix of commit SHAs ({each}); run them all again at one commit (`{RERUN}`)')
    return shas[0], stamps
