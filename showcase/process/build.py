"""Check the Process timeline's records and render them as weeks of cited claims (ADR-0016).

showcase/build/offline.py runs it on the copied section (parallel tickets, Q9).
Usage: python3 showcase/process/build.py FOLDER SHA DATE
"""

import datetime
import html
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(REPO / 'showcase/build'))
from excerpt import excerpt_html, lines_holding  # noqa: E402

LANES = ('Shared', 'Ada/SPARK', 'Java', 'Rust')
FIELDS = ('id', 'date', 'claim', 'who', 'lane', 'evidence')
CLAIM_ID = re.compile(r'[a-z]+(?:-[a-z]+)*/[a-z0-9]+(?:-[a-z0-9]+)*')
ISO = re.compile(r'\d{4}-\d\d-\d\d')
ID = re.compile(r'ADR-\d{4}|AS\d+|[JAEPCXTDS]\d+')
DATED_FILE = re.compile(r'(?:agent-log|docs/grilling)/(\d{4}-\d\d-\d\d)-')
NAMED_NUMBER = re.compile(r'#\d+|ADR-\d{4}|\b[A-Z]+\d+\b|\d{4}-\d\d-\d\d')
MONTHS = ('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
          'September', 'October', 'November', 'December')


def team(read):
    """The students named by the weekly overview's per-student headings."""
    return [line[4:].strip() for line in (read('AGENT_LOG.md') or '').splitlines() if line.startswith('### ')]


def resolves(id, read, paths):
    if not ID.fullmatch(id):
        return False
    if id.startswith('ADR-'):
        return any(path.startswith('docs/adr/%s-' % id[4:]) for path in paths)
    if id.startswith('T'):
        return re.search(r': %s\b' % id, read('SPEC.md') or '') is not None
    row = re.compile(r'^\| %s \|' % id, re.M)
    return any(row.search(read(document) or '') for document in ('SPEC.md', 'TEST.md'))


def dates_of(path, line, cited, year):
    """The dates an evidence line gives its claim: a dated file's own date, the weekly overview's
    date column, or the ISO dates inside the excerpt. None when it gives none."""
    named = DATED_FILE.match(path)
    if named:
        return [named.group(1)]
    if path == 'AGENT_LOG.md' and line.startswith('| '):
        day = re.findall(r'\d\d-\d\d', line.split('|')[1])
        return [year + day[-1]] if day else None
    return ISO.findall(cited) or None


def date_of(text):
    if not isinstance(text, str) or not ISO.fullmatch(text):
        return None
    try:
        return datetime.date.fromisoformat(text)
    except ValueError:
        return None


def check_count(record, paths):
    """A number in a claim must be a count the records state and the revision supports."""
    numbers = re.findall(r'\d+', NAMED_NUMBER.sub('', record['claim']))
    count = record.get('count')
    if count is None:
        return ['unsupported count %s' % ', '.join(numbers)] if numbers else []
    day = count.get('log_entries_on') if isinstance(count, dict) else None
    if date_of(day) is None or not isinstance(count.get('value'), int):
        return ['count needs an integer value and a log_entries_on date']
    found = sum(1 for path in paths if path.startswith('agent-log/%s-' % day) and path.endswith('.md'))
    problems = []
    if found != count['value']:
        problems.append('unsupported count %d: %d agent-log entries dated %s' % (count['value'], found, day))
    if numbers != [str(count['value'])]:
        problems.append('the claim must state the count %d once' % count['value'])
    return problems


def check_evidence(record, evidence, read):
    path, cited = evidence.get('path'), evidence.get('excerpt')
    if not path or not cited:
        return ['absent evidence path or excerpt']
    found = lines_holding(read(path) or '', cited)
    if len(found) != 1:
        return ['unresolved reference: %d lines of %s hold "%s"' % (len(found), path, cited)]
    number, line = found[0]
    dates = dates_of(path, line, cited, record['date'][:5])
    if dates and record['date'] not in dates:
        return ['date %s contradicts %s:%d (%s)' % (record['date'], path, number, ', '.join(dates))]
    return []


def check_ids(claims):
    """Every problem with the claims' ids: each is <section>/<slug> and no two claims share one
    (parallel tickets, Q8). A claim without an id is reported by check as an absent field."""
    problems, seen = [], set()
    for n, claim in enumerate(claims, 1):
        claim_id = claim.get('id')
        if claim_id is None:
            continue
        if not isinstance(claim_id, str) or not CLAIM_ID.fullmatch(claim_id):
            problems.append('Record %d: id %r is not <section>/<slug>' % (n, claim_id))
        elif claim_id in seen:
            problems.append('Record %d: duplicate id %r' % (n, claim_id))
        else:
            seen.add(claim_id)
    return problems


def check(records, read, paths):
    """Every problem with records against the documents at one revision: read(path) gives
    a file's text or None, paths lists its files. An empty list means publishable."""
    problems = check_ids(records)
    students = team(read)
    for n, record in enumerate(records, 1):
        found = []
        absent = [field for field in FIELDS if not record.get(field)]
        if absent:
            problems.append('Record %d: absent %s' % (n, ', '.join(absent)))
            continue
        dated = date_of(record['date']) is not None
        if not dated:
            found.append('invalid date %r' % record['date'])
        if isinstance(record['who'], list):
            found += ['unknown student %r' % who for who in record['who'] if who not in students]
        else:
            found.append('who must list students')
        if record['lane'] not in LANES:
            found.append('unknown lane %r' % record['lane'])
        found += ['unresolved id %r' % id for id in record.get('ids', []) if not resolves(id, read, paths)]
        if dated:
            for evidence in record['evidence']:
                found += check_evidence(record, evidence, read)
        found += check_count(record, paths)
        problems += ['Record %d: %s' % (n, problem) for problem in found]
    return problems



def day_name(day):
    return '%d %s' % (day.day, MONTHS[day.month - 1])


def item(record, read, sha, date):
    day = date_of(record['date'])
    ids = ' '.join('<code>%s</code>' % html.escape(id) for id in record.get('ids', []))
    sources = ''.join(
        excerpt_html(html.escape(evidence['path'].rsplit('/', 1)[-1]), 'Process', date, sha, evidence['path'],
                *lines_holding(read(evidence['path']), evidence['excerpt'])[0], evidence['excerpt'])
        for evidence in record['evidence'])
    return ('<li><time datetime="%s">%s</time><p class="claim">%s</p>'
            '<p class="who">%s%s</p>%s</li>') % (
        record['date'], day_name(day), html.escape(record['claim']),
        html.escape(', '.join(record['who'])), ' · ' + ids if ids else '', sources)


def render(records, read, paths, sha, date):
    """The timeline's HTML at revision sha of date: one section per week from Monday, a column
    per lane with work that week. Records with any problem stop the build."""
    problems = check(records, read, paths)
    if problems:
        raise SystemExit('Timeline records at %s:\n%s' % (sha[:7], '\n'.join(problems)))
    weeks = {}
    for record in sorted(records, key=lambda r: r['date']):
        day = date_of(record['date'])
        monday = day - datetime.timedelta(days=day.weekday())
        weeks.setdefault(monday, {}).setdefault(record['lane'], []).append(record)
    sections = ['<p class="source">Process evidence %s / %s</p>' % (date, sha[:7])]
    for monday, lanes in sorted(weeks.items()):
        columns = ''.join(
            '<div class="lane" data-lane="%s"><h4>%s</h4><ol>%s</ol></div>' % (
                lane, lane, ''.join(item(record, read, sha, date) for record in lanes[lane]))
            for lane in LANES if lane in lanes)
        sections.append('<section class="week" aria-labelledby="week-%s"><h3 id="week-%s">Week of %s %d</h3>'
                        '<div class="lanes">%s</div></section>' % (
                            monday, monday, day_name(monday), monday.year, columns))
    return '\n'.join(sections)


def fill(folder, sha, date):
    """Fill the copied Process page's timeline from the records at the process revision sha."""
    def read(path):
        try:
            return subprocess.check_output(['git', 'show', sha + ':' + path], cwd=REPO, encoding='utf-8',
                                           stderr=subprocess.DEVNULL)
        except subprocess.CalledProcessError:
            return None

    records = read('showcase/process/claims.json')
    if records is None:
        rendered = '<p>No timeline records at %s.</p>' % sha[:7]
    else:
        paths = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', sha], cwd=REPO, text=True).split('\n')
        rendered = render(json.loads(records), read, paths, sha, date)
    page = Path(folder) / 'index.html'
    text = page.read_text(encoding='utf-8')
    text = re.sub(r'(?s)(<div id="timeline">).*?(</div>)', lambda m: m.group(1) + rendered + m.group(2), text, count=1)
    page.write_text(text, encoding='utf-8')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    fill(*sys.argv[1:])
