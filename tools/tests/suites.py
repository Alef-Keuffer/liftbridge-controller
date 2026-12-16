"""Find every test suite of the shared folders by file name, so ./check and ci.yml name none.

    python3 tools/tests/suites.py              prints each suite: its name, then its command
    python3 tools/tests/suites.py --run KIND   runs every suite of KIND, failing if one fails

A `*browser.test.js` file is in the `browser` suite (KIND browser), any other
`*.test.js` in `node-units` (KIND node), and each folder holding a `test_*.py`
is a suite of its own, run with `unittest discover` (KIND python). The suite
of a folder is named by its path, with `-` for `/`. `--run` fails when no suite
is of KIND, so a broken discovery never passes by running nothing.
"""
import os
import re
import subprocess
import sys
from collections import namedtuple
from fnmatch import fnmatch

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NOT_SHARED = ('reference/', 'rust/', 'java/', 'ada/', 'site/runs/src/')  # ADR-0007
TEST_LIKE = re.compile(r'^(test|.*[._-]tests?(?=[._-])).*\.(py|js|mjs|cjs)$', re.IGNORECASE)

Suite = namedtuple('Suite', 'name kind command files')


def shared(paths):
    return sorted(path for path in paths if not path.startswith(NOT_SHARED))


def suites(paths):
    """The suites that run the test files among paths (relative to the repository, with `/`)."""
    files = shared(paths)
    node = [path for path in files if path.endswith('.test.js')]
    browser = [path for path in node if path.endswith('browser.test.js')]
    units = [path for path in node if path not in browser]
    python = {}
    for path in files:
        folder, name = os.path.split(path)
        if folder and fnmatch(name, 'test_*.py'):
            python.setdefault(folder, []).append(path)
    found = [Suite(folder.replace('/', '-'), 'python', ['python3', '-m', 'unittest', 'discover', folder], tests)
             for folder, tests in sorted(python.items())]
    found += [Suite(name, kind, ['node', '--test'] + tests, tests)
              for name, kind, tests in (('node-units', 'node', units), ('browser', 'browser', browser)) if tests]
    return found


def orphans(paths):
    """The files among paths named like a test that are not in exactly one suite."""
    counts = {}
    for suite in suites(paths):
        for path in suite.files:
            counts[path] = counts.get(path, 0) + 1
    return [path for path in shared(paths)
            if TEST_LIKE.match(os.path.basename(path)) and counts.get(path) != 1]


def repository_files():
    """The files git tracks or would track, as they are in the working tree."""
    listed = subprocess.check_output(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
                                     cwd=REPO, universal_newlines=True)
    return [path for path in listed.split('\0') if path and os.path.isfile(os.path.join(REPO, path))]


def main(argv):
    found = suites(repository_files())
    if argv[:1] != ['--run']:
        spaced = [path for suite in found for path in suite.files if len(path.split()) > 1]
        if spaced:
            print('./check splits commands on spaces; rename: ' + ', '.join(spaced), file=sys.stderr)
            return 1
        for suite in found:
            print(suite.name, *suite.command)
        return 0
    kind = argv[1] if len(argv) == 2 else None
    chosen = [suite for suite in found if suite.kind == kind]
    if not chosen:
        print('no %s suite; KIND is python, node or browser' % kind, file=sys.stderr)
        return 1
    failed = []
    for suite in chosen:
        print('=== ' + suite.name, flush=True)
        if subprocess.call(suite.command, cwd=REPO) != 0:
            failed.append(suite.name)
    if failed:
        print('FAILED: ' + ' '.join(failed), file=sys.stderr)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
