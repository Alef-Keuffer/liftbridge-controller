"""Count the process at one revision and name the claims whose cited passages changed since review (ADR-0016).

showcase/build/offline.py runs it on the copied page with the process revision; it writes the
page and metrics.json, the same numbers as data, both labelled with the revision and its date.
Usage: python3 showcase/process/metrics/build.py FOLDER SHA DATE
       python3 showcase/process/metrics/build.py --record CLAIM_ID...
"""

import html
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path

RECORD = 'showcase/process/metrics/reviewed.json'
QUOTED = 'showcase/process/metrics/quoted.json'
CLAIMS = re.compile(r'showcase/process/(?:.+/)?claims\.json')
ENTRY = re.compile(r'agent-log/(\d{4}-\d\d-\d\d)-[^/]+\.md')
PULL_REQUEST = re.compile(r'Merge pull request #(\d+) ')
SOURCE = re.compile(r'(<p class="source" id="metrics-source">).*?(</p>)')
BODY = re.compile(r'(?s)(<div id="metrics">).*?(</div>)')

_spec = importlib.util.spec_from_file_location('timeline', Path(__file__).resolve().parent.parent / 'build.py')
timeline = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(timeline)
lines_holding, excerpt_html = timeline.lines_holding, timeline.excerpt_html


def claims(read, paths):
    """Every Process claim at a revision, from each section's claims.json in path order."""
    return [claim for path in sorted(p for p in paths if CLAIMS.fullmatch(p)) for claim in json.loads(read(path))]


def cited_lines(claim, read):
    """[path, line] of each of the claim's evidence excerpts; line is None unless exactly one line holds it."""
    cited = []
    for evidence in claim['evidence']:
        found = lines_holding(read(evidence['path']) or '', evidence['excerpt'])
        cited.append([evidence['path'], found[0][1] if len(found) == 1 else None])
    return cited


def recorded(read):
    """Claim id -> the cited lines its last independent review compared (#314–#317, renewed in #318)."""
    return json.loads(read(RECORD) or '{}')


def differences(claim, read, reviewed):
    if len(reviewed) != len(claim['evidence']):
        return ['%d cited passages, reviewed with %d' % (len(claim['evidence']), len(reviewed))]
    found = []
    for evidence, (was_path, was) in zip(claim['evidence'], reviewed):
        path, excerpt = evidence['path'], evidence['excerpt']
        lines = lines_holding(read(path) or '', excerpt)
        if path != was_path:
            found.append('%s cited, reviewed in %s' % (path, was_path))
        elif len(lines) != 1:
            found.append('%s: "%s" on %d lines' % (path, excerpt, len(lines)))
        elif lines[0][1] != was:
            found.append('%s:%d now "%s", reviewed as "%s"' % (path, lines[0][0], lines[0][1], was))
    return found


def review_state(records, read, reviewed):
    """Which claims match the passages they were reviewed against, which changed, which have no
    review yet, and which reviews name a claim that is gone (grader experience, Q43)."""
    state = {'changed': {}, 'reviewed': 0, 'not_yet_reviewed': []}
    for claim in records:
        if claim['id'] not in reviewed:
            state['not_yet_reviewed'].append(claim['id'])
            continue
        found = differences(claim, read, reviewed[claim['id']])
        if found:
            state['changed'][claim['id']] = found
        else:
            state['reviewed'] += 1
    state['stale'] = sorted(set(reviewed) - {claim['id'] for claim in records})
    return state


def quotes(read):
    """Numbers the students wrote, kept as written with the one line that holds each."""
    students = timeline.team(read)
    kept = []
    for quote in json.loads(read(QUOTED) or '[]'):
        if quote['who'] not in students:
            raise SystemExit('Quote "%s": unknown student %r' % (quote['excerpt'], quote['who']))
        found = lines_holding(read(quote['path']) or '', quote['excerpt'])
        if len(found) != 1:
            raise SystemExit('Missing quote: %d lines of %s hold "%s"' % (len(found), quote['path'], quote['excerpt']))
        kept.append({'who': quote['who'], 'path': quote['path'], 'line': found[0][0], 'text': found[0][1].strip(),
                     'excerpt': quote['excerpt']})
    return kept


def metrics(read, paths, merges, reviewed):
    """The process counted at one revision: paths lists its files, read(path) gives one's text,
    merges are the subjects of the merge commits in its history."""
    days = {}
    for path in paths:
        entry = ENTRY.fullmatch(path)
        if entry:
            days[entry.group(1)] = days.get(entry.group(1), 0) + 1
    records = claims(read, paths)
    sections = {}
    for claim in records:
        section = sections.setdefault(claim['id'].split('/')[0], {'claims': 0, 'evidence': 0})
        section['claims'] += 1
        section['evidence'] += len(claim['evidence'])
    return {
        'agent_log': {'entries': sum(days.values()), 'days': dict(sorted(days.items()))},
        'decisions': {'adrs': sum(1 for p in paths if re.fullmatch(r'docs/adr/\d{4}-[^/]+\.md', p)),
                      'grilling_records': sum(1 for p in paths if re.fullmatch(r'docs/grilling/\d{4}-[^/]+\.md', p))},
        'pull_requests': {'merged': len({m.group(1) for m in map(PULL_REQUEST.match, merges) if m})},
        'claims': {'sections': dict(sorted(sections.items())), 'review': review_state(records, read, reviewed)},
        'quoted': quotes(read),
    }


def row(*cells):
    return '<tr>%s</tr>' % ''.join('<td>%s</td>' % cell for cell in cells)


def render(data, sha, date):
    """The metrics section of the page, from the data written beside it."""
    log, review = data['agent_log'], data['claims']['review']
    days = ''.join(row(html.escape(day), count) for day, count in log['days'].items())
    sections = ''.join(row('<code>%s</code>' % html.escape(name), s['claims'], s['evidence'])
                       for name, s in data['claims']['sections'].items())
    changed = ''.join('<li><code>%s</code><ul>%s</ul></li>' % (
        html.escape(claim_id), ''.join('<li>%s</li>' % html.escape(found) for found in findings))
        for claim_id, findings in review['changed'].items())
    quoted = ''.join(excerpt_html(html.escape(quote['who']), 'Process', date, sha, quote['path'], quote['line'],
                                  quote['text'], quote['excerpt']) for quote in data['quoted'])
    return '\n'.join([
        '<section id="agent-log" aria-labelledby="agent-log-title"><h2 id="agent-log-title">Agent sessions</h2>',
        '<p><strong>%d</strong> dated entries in agent-log/ over %d days. A session may write more than one entry, '
        'so this counts entries, not sessions.</p>' % (log['entries'], len(log['days'])),
        '<div class="table"><table><thead><tr><th scope="col">Day</th><th scope="col">Entries</th></tr></thead>'
        '<tbody>%s</tbody></table></div></section>' % days,
        '<section id="decisions" aria-labelledby="decisions-title"><h2 id="decisions-title">Decisions</h2>',
        '<p><strong>%d</strong> ADRs in docs/adr/ and <strong>%d</strong> grilling records in docs/grilling/.</p>'
        '</section>' % (data['decisions']['adrs'], data['decisions']['grilling_records']),
        '<section id="pull-requests" aria-labelledby="pull-requests-title">'
        '<h2 id="pull-requests-title">Pull requests</h2>',
        '<p><strong>%d</strong> pull requests merged into this revision’s history by a merge commit, counted from '
        '<code>git log --merges</code>. Other GitHub figures need the network and change after the fact, so they are '
        'not shown.</p></section>' % data['pull_requests']['merged'],
        '<section id="claims" aria-labelledby="claims-title"><h2 id="claims-title">Process claims</h2>',
        '<div class="table"><table><thead><tr><th scope="col">Section</th><th scope="col">Claims</th>'
        '<th scope="col">Cited passages</th></tr></thead><tbody>%s</tbody></table></div>' % sections,
        '<p id="review-state"><strong>%d</strong> claims match the passages their independent review compared; '
        '<strong>%d</strong> have no review yet.</p>' % (review['reviewed'], len(review['not_yet_reviewed'])),
        '<h3>Cited passages changed since review</h3><ul id="changed">%s</ul></section>' % (
            changed or '<li>None.</li>'),
        '<section id="quoted" aria-labelledby="quoted-title"><h2 id="quoted-title">Numbers in the students’ words</h2>',
        '<p>These numbers are quoted as their authors wrote them and are not recomputed, so they may differ from the '
        'counts above.</p>%s</section>' % quoted,
        '<p class="source"><a href="metrics.json" download>These metrics as data (metrics.json)</a></p>',
    ])


def fill(folder, sha, date):
    """Write metrics.json and the copied page's metrics, counted at the process revision sha."""
    def read(path):
        try:
            return subprocess.check_output(['git', 'show', sha + ':' + path], cwd=timeline.REPO, encoding='utf-8',
                                           stderr=subprocess.DEVNULL)
        except subprocess.CalledProcessError:
            return None

    def git(*args):
        return subprocess.check_output(['git'] + list(args), cwd=timeline.REPO, encoding='utf-8').split('\n')

    data = dict(revision=sha, date=date, **metrics(read, git('ls-tree', '-r', '--name-only', sha),
                                                   git('log', '--merges', '--format=%s', sha), recorded(read)))
    for claim_id, found in data['claims']['review']['changed'].items():
        print('Review %s again: %s' % (claim_id, '; '.join(found)), file=sys.stderr)
    folder = Path(folder)
    (folder / 'metrics.json').write_text(json.dumps(data, indent=1, sort_keys=True, ensure_ascii=False) + '\n',
                                         encoding='utf-8')
    page = folder / 'index.html'
    text = page.read_text(encoding='utf-8')
    text = SOURCE.sub(lambda m: m.group(1) + 'Process evidence %s / %s' % (date, sha[:7]) + m.group(2), text)
    text = BODY.sub(lambda m: m.group(1) + render(data, sha, date) + m.group(2), text, count=1)
    page.write_text(text, encoding='utf-8')


def record(ids):
    """After a renewed review, record the passages the claims ids were compared against, in the working tree."""
    def read(path):
        file = timeline.REPO / path
        return file.read_text(encoding='utf-8') if file.is_file() else None

    paths = subprocess.check_output(['git', 'ls-files'], cwd=timeline.REPO, text=True).split('\n')
    by_id = {claim['id']: claim for claim in claims(read, paths)}
    unknown = [claim_id for claim_id in ids if claim_id not in by_id]
    if unknown:
        raise SystemExit('No claim %s' % ', '.join(unknown))
    cited = {claim_id: cited_lines(by_id[claim_id], read) for claim_id in ids}
    unresolved = ['%s: %s' % (claim_id, path) for claim_id, lines in cited.items() for path, line in lines if line is None]
    if unresolved:
        raise SystemExit('Excerpt not on exactly one line: %s' % ', '.join(unresolved))
    reviewed = recorded(read)
    reviewed.update(cited)
    (timeline.REPO / RECORD).write_text(json.dumps(reviewed, indent=1, sort_keys=True, ensure_ascii=False) + '\n',
                                        encoding='utf-8')


if __name__ == '__main__':
    if sys.argv[1:2] == ['--record'] and len(sys.argv) > 2:
        record(sys.argv[2:])
    elif len(sys.argv) == 4:
        fill(*sys.argv[1:])
    else:
        raise SystemExit(__doc__)
