import copy
import json
import re
import subprocess
import unittest
from pathlib import Path

import corrections

FOLDER = Path(__file__).resolve().parent
RECORDS = json.loads((FOLDER / 'claims.json').read_text(encoding='utf-8'))


def worktree(path):
    try:
        return (corrections.REPO / path).read_text(encoding='utf-8')
    except OSError:
        return None


PATHS = subprocess.check_output(['git', 'ls-files'], cwd=corrections.REPO, text=True).splitlines()


def problems(change):
    record = copy.deepcopy(RECORDS[0])
    change(record)
    return corrections.check([record], worktree, PATHS)


class Records(unittest.TestCase):
    def test_every_committed_example_has_its_fields_and_resolving_citations(self):
        self.assertEqual(corrections.check(RECORDS, worktree, PATHS), [])

    def test_each_student_has_two_corrections_and_the_rejection_stands_apart(self):
        corrected = [who for record in RECORDS if record['kind'] == 'correction' for who in record['who']]
        for student in ('Alef Keuffer', 'Diogo Ferreira', 'Luís Arruda'):
            self.assertGreaterEqual(corrected.count(student), 2, student)
        self.assertEqual([r['id'] for r in RECORDS if r['kind'] == 'rejection'], ['corrections/pr-41-role-fencing'])

    def test_every_linked_commit_is_in_the_history_not_a_rebased_copy(self):
        commits = [link['url'].rsplit('/', 1)[1] for record in RECORDS for link in record['links'] if '/commit/' in link['url']]
        self.assertTrue(commits)
        for commit in commits:
            with self.subTest(commit=commit):
                self.assertEqual(subprocess.call(['git', 'merge-base', '--is-ancestor', commit, 'HEAD'],
                                                 cwd=corrections.REPO, stderr=subprocess.DEVNULL), 0)

    def test_an_absent_correction_field_is_rejected(self):
        for field in ('proposal', 'defect', 'detection', 'detected_by', 'resolution', 'links'):
            with self.subTest(field=field):
                self.assertEqual(problems(lambda r: r.pop(field)), ['Record 1: absent %s' % field])

    def test_an_unknown_kind_is_rejected(self):
        self.assertEqual(problems(lambda r: r.update(kind='accepted')), ["Record 1: unknown kind 'accepted'"])

    def test_a_link_outside_the_repository_on_github_is_rejected(self):
        self.assertEqual(problems(lambda r: r.update(links=[{'label': 'PR', 'url': 'https://example.com/pull/35'}])),
                         ["Record 1: link 'https://example.com/pull/35' is not on the repository's GitHub"])

    def test_a_link_without_a_label_is_rejected(self):
        url = 'https://github.com/Alef-Keuffer/liftbridge-controller/pull/35'
        self.assertEqual(problems(lambda r: r.update(links=[{'url': url}])), ["Record 1: link %r has no label" % url])

    def test_a_citation_that_resolves_nowhere_is_rejected(self):
        self.assertEqual(problems(lambda r: r['evidence'].append({'path': 'AGENT_LOG.md', 'excerpt': 'no such line'})),
                         ['Record 1: unresolved reference: 0 lines of AGENT_LOG.md hold "no such line"'])


class Page(unittest.TestCase):
    page = (FOLDER / 'index.html').read_text(encoding='utf-8')

    def test_the_committed_page_is_rendered_from_the_records(self):
        reviewed = re.search(r'data-revision="([0-9a-f]{40})"', self.page).group(1)
        self.assertEqual(self.page, corrections.page(RECORDS, reviewed))

    def test_each_example_separates_who_proposed_from_who_found_it(self):
        article = self.page[self.page.index('<article id="java-t20-confirmation"'):]
        article = article[:article.index('</article>')]
        self.assertIn('<dt>Proposed</dt><dd>In Diogo&#x27;s controller session for #174, Antigravity', article)
        self.assertIn('<dt>Found by</dt><dd>Alef Keuffer&#x27;s review, with artmear&#x27;s reviews', article)
        self.assertIn('<a data-process="agent-log/2026-12-09-2250Z-pr184-java-s2-review-fixes.md" '
                      'data-excerpt="PR review by Alef-Keuffer (and artmear).">', article)
        self.assertIn('<dt>Attribution note</dt>', article)

    def test_students_come_in_overview_order_and_the_rejection_last(self):
        headings = re.findall(r'<h2 id="[^"]+">([^<]+)</h2>', self.page)
        self.assertEqual(headings, ['Alef Keuffer', 'Diogo Ferreira', 'Luís Arruda', 'A tooling decision: PR #41'])

    def test_every_citation_is_in_the_form_the_offline_build_resolves(self):
        cited = re.findall(r'<a data-process="[^"]+" data-excerpt="[^"]+">[^<]+</a>', self.page)
        self.assertEqual(len(cited), sum(len(record['evidence']) for record in RECORDS))


if __name__ == '__main__':
    unittest.main()
