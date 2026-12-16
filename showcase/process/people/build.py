"""Check the People page's claims and put each in its list with its evidence (ADR-0016).

showcase/build/offline.py runs it on the copied page after showcase/process/build.py.
Usage: python3 showcase/process/people/build.py FOLDER SHA DATE
"""

import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path

CLAIMS = 'showcase/process/people/claims.json'
LIST = re.compile(r'(<ol class="claims" data-place="([a-z/]+)">)(</ol>)')
SOURCE = re.compile(r'(<p class="source" id="people-source">).*?(</p>)')
NO_RECORDS = 'No records of shared work and workflows at this process revision.'

_spec = importlib.util.spec_from_file_location('timeline', Path(__file__).resolve().parent.parent / 'build.py')
timeline = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(timeline)


def render(page, records, read, paths, sha, date):
    """page with each claim list filled from records at revision sha of date. Records with a
    problem, a claim placed in no list, or a list with no claim stop the build."""
    problems = timeline.check(records, read, paths)
    places = LIST.findall(page)
    lists = {place for _, place, _ in places}
    placed = {}
    for record in records:
        placed.setdefault(record.get('place'), []).append(record)
    problems += ['%s: no list for place %r' % (record['id'], place)
                 for place, group in placed.items() if place not in lists for record in group]
    problems += ['list %r has no claim' % place for place in sorted(lists - set(placed))]
    if problems:
        raise SystemExit('People records at %s:\n%s' % (sha[:7], '\n'.join(problems)))
    page = LIST.sub(lambda m: m.group(1) + ''.join(timeline.item(record, read, sha, date)
                                                   for record in placed[m.group(2)]) + m.group(3), page)
    return SOURCE.sub(lambda m: m.group(1) + 'Process evidence %s / %s' % (date, sha[:7]) + m.group(2), page)


def fill(folder, sha, date):
    def read(path):
        try:
            return subprocess.check_output(['git', 'show', sha + ':' + path], cwd=timeline.REPO, encoding='utf-8',
                                           stderr=subprocess.DEVNULL)
        except subprocess.CalledProcessError:
            return None

    page = Path(folder) / 'index.html'
    text = page.read_text(encoding='utf-8')
    records = read(CLAIMS)
    if records is None:
        text = SOURCE.sub(lambda m: m.group(1) + NO_RECORDS + m.group(2), text)
    else:
        paths = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', sha], cwd=timeline.REPO,
                                        text=True).split('\n')
        text = render(text, json.loads(records), read, paths, sha, date)
    page.write_text(text, encoding='utf-8')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    fill(*sys.argv[1:])
