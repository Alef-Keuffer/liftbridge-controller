"""Check the agent corrections in claims.json and render them as index.html (#312; grader experience, Q32, Q39).

Usage: python3 showcase/process/corrections/corrections.py [REVIEWED]
REVIEWED is the main commit the citations were checked at; it defaults to the page's current one.
The offline build replaces each cited link with its excerpt at the process revision (showcase/build/offline.py).
"""

import html
import unicodedata
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path

FOLDER = Path(__file__).resolve().parent
REPO = FOLDER.parent.parent.parent
_spec = importlib.util.spec_from_file_location('timeline', FOLDER.parent / 'build.py')
timeline = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(timeline)

FIELDS = ('kind', 'proposal', 'defect', 'detection', 'detected_by', 'resolution', 'links')
KINDS = ('correction', 'rejection')
GITHUB = 'https://github.com/Alef-Keuffer/liftbridge-controller/'
ROWS = (('Proposed', 'proposal'), ('Defect', 'defect'), ('Found by', 'detected_by'),
        ('How it was found', 'detection'), ('Resolution', 'resolution'), ('Attribution note', 'note'))


def check(records, read, paths):
    """Every problem with records at one revision, as showcase/process/build.py's check, plus the
    fields of a correction and links to the repository on GitHub. An empty list means publishable."""
    problems = timeline.check(records, read, paths)
    for n, record in enumerate(records, 1):
        absent = [field for field in FIELDS if not record.get(field)]
        if absent:
            problems.append('Record %d: absent %s' % (n, ', '.join(absent)))
            continue
        if record['kind'] not in KINDS:
            problems.append('Record %d: unknown kind %r' % (n, record['kind']))
        for link in record['links']:
            if not str(link.get('url')).startswith(GITHUB):
                problems.append('Record %d: link %r is not on the repository\'s GitHub' % (n, link.get('url')))
            if not link.get('label'):
                problems.append('Record %d: link %r has no label' % (n, link.get('url')))
    return problems


def article(record):
    rows = ''.join('<dt>%s</dt><dd>%s</dd>' % (title, html.escape(record[field]))
                   for title, field in ROWS if record.get(field))
    cited = ''.join('<li><a data-process="%s" data-excerpt="%s">%s</a></li>' % (
        html.escape(e['path']), html.escape(e['excerpt']), html.escape(e['path'].rsplit('/', 1)[-1]))
        for e in record['evidence'])
    links = ' · '.join('<a href="%s">%s ↗</a>' % (html.escape(link['url']), html.escape(link['label']))
                       for link in record['links'])
    ids = ''.join(' · <code>%s</code>' % html.escape(spec_id) for spec_id in record.get('ids', []))
    return ('<article id="%s"><h3>%s</h3><p class="who"><time datetime="%s">%s</time> · %s%s</p>'
            '<dl>%s<dt>Evidence</dt><dd><ul class="cited">%s</ul><p class="links">%s</p></dd></dl></article>\n') % (
        record['id'].split('/', 1)[1], html.escape(record['claim']), record['date'],
        timeline.day_name(timeline.date_of(record['date'])), html.escape(record['lane']), ids, rows, cited, links)


def anchor(student):
    return unicodedata.normalize('NFKD', student.split()[0].lower()).encode('ascii', 'ignore').decode()


def section(heading_id, heading, records):
    return '<section aria-labelledby="%s"><h2 id="%s">%s</h2>\n%s</section>\n' % (
        heading_id, heading_id, html.escape(heading), ''.join(article(record) for record in records))


def page(records, reviewed):
    """The whole index.html: one section per student, in the weekly overview's order, then the rejection."""
    students = dict.fromkeys(timeline.team(lambda path: (REPO / path).read_text(encoding='utf-8')))
    corrected = [record for record in sorted(records, key=lambda r: r['date']) if record['kind'] == 'correction']
    body = ''.join(section(anchor(student), student, [r for r in corrected if student in r['who']])
                   for student in students if any(student in r['who'] for r in corrected))
    body += section('rejection', 'A tooling decision: PR #41', [r for r in records if r['kind'] == 'rejection'])
    return TEMPLATE % {'reviewed': reviewed, 'sections': body}


TEMPLATE = '''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Lift bridge controller · Agent corrections</title>
  <link rel="stylesheet" href="../../overview/report.css">
  <link rel="stylesheet" href="../process.css">
  <link rel="stylesheet" href="corrections.css">
  <script defer src="../../overview/report.js"></script>
</head>
<body data-section="Process">
<header></header>
<main id="corrections">
  <section class="lead">
    <p class="label">Process / Agent corrections</p>
    <h1>Agent corrections</h1>
    <p>Two examples per student where agent work was wrong, and how it was found and fixed. Each example names
      what the agent proposed, the defect, who or what found it and how, and the resolution. The agent that
      proposed the work and the person or check that caught the problem are named apart. Each claim cites the
      line of the dated record that supports it; the pull request reviews and commits are linked on GitHub.</p>
    <p class="source" data-revision="%(reviewed)s">Process evidence at %(reviewed)s</p>
  </section>
%(sections)s</main>
<footer></footer>
</body>
</html>
'''


def main(argv):
    target = FOLDER / 'index.html'
    reviewed = argv[0] if argv else re.search(r'data-revision="([0-9a-f]{40})"', target.read_text(encoding='utf-8')).group(1)
    records = json.loads((FOLDER / 'claims.json').read_text(encoding='utf-8'))

    def read(path):
        try:
            return subprocess.check_output(['git', 'show', reviewed + ':' + path], cwd=REPO, encoding='utf-8',
                                           stderr=subprocess.DEVNULL)
        except subprocess.CalledProcessError:
            return None

    paths = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', reviewed], cwd=REPO, text=True).splitlines()
    problems = check(records, read, paths)
    if problems:
        raise SystemExit('Corrections at %s:\n%s' % (reviewed[:7], '\n'.join(problems)))
    target.write_text(page(records, reviewed), encoding='utf-8')


if __name__ == '__main__':
    main(sys.argv[1:])
