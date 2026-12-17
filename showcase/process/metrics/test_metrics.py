import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import build

HERE = Path(__file__).resolve().parent
REPO = build.timeline.REPO

AGENT_LOG = '# Weekly overview\n\n### Alef Keuffer\n\n### Luís Arruda\n'
RETROSPECTIVE = ('# Retrospective\n\n'
                 'I ran most of the agent sessions (2 of the 3 entries in agent-log/).\n'
                 'The Rust CI job went from about 8.5 minutes to about 1.5.\n')
TIMELINE_CLAIMS = [
    {'id': 'timeline/first', 'date': '2026-11-26', 'claim': 'The glossary came first.', 'who': ['Alef Keuffer'],
     'lane': 'Shared', 'evidence': [{'path': 'agent-log/2026-11-26-1138Z-first.md', 'excerpt': 'before any code'}]},
    {'id': 'timeline/rust', 'date': '2026-12-02', 'claim': 'Rust started early.', 'who': ['Luís Arruda'],
     'lane': 'Rust', 'evidence': [{'path': 'RETROSPECTIVE.md', 'excerpt': 'The Rust CI job went'},
                                  {'path': 'agent-log/2026-12-02-0912Z-rust.md', 'excerpt': 'real threads'}]},
]
PEOPLE_CLAIMS = [
    {'id': 'people/owner', 'place': 'a/b', 'date': '2026-11-26', 'claim': 'Alef owns Ada.', 'who': ['Alef Keuffer'],
     'lane': 'Ada/SPARK', 'evidence': [{'path': 'agent-log/2026-11-26-1138Z-first.md', 'excerpt': 'Ada owner'}]},
]
QUOTED = [{'who': 'Alef Keuffer', 'path': 'RETROSPECTIVE.md', 'excerpt': '2 of the 3 entries'}]


def revision(**changed):
    """A small process revision: path -> text, with changed paths replaced (None removes one)."""
    files = {
        'AGENT_LOG.md': AGENT_LOG,
        'RETROSPECTIVE.md': RETROSPECTIVE,
        'agent-log/README.md': '# Agent log entries\n',
        'agent-log/2026-11-26-1138Z-first.md': '# First\n\n- written before any code\n- by the Ada owner\n',
        'agent-log/2026-11-26-1210Z-second.md': '# Second, same session\n',
        'agent-log/2026-12-02-0912Z-rust.md': '# Rust\n\n- runs on real threads\n- tested\n',
        'docs/adr/0001-span-owner.md': '# ADR\n',
        'docs/adr/0002-revoke.md': '# ADR\n',
        'docs/grilling/2026-11-26-first.md': '# Grilling\n',
        'showcase/process/claims.json': json.dumps(TIMELINE_CLAIMS),
        'showcase/process/people/claims.json': json.dumps(PEOPLE_CLAIMS),
        'showcase/process/metrics/quoted.json': json.dumps(QUOTED),
    }
    files.update(changed)
    files = {path: text for path, text in files.items() if text is not None}
    return files.get, sorted(files)


MERGES = ['Merge pull request #12 from a/b', 'Merge remote-tracking branch origin/main',
          'Merge pull request #15 from a/c', 'Merge pull request #12 from a/b']


class Metrics(unittest.TestCase):
    def test_counts_dated_log_entries_per_day_with_several_per_session(self):
        read, paths = revision()
        counted = build.metrics(read, paths, MERGES, {})
        self.assertEqual(counted['agent_log'], {'entries': 3, 'days': {'2026-11-26': 2, '2026-12-02': 1}})

    def test_counts_decisions_claims_and_evidence_per_section(self):
        read, paths = revision()
        counted = build.metrics(read, paths, MERGES, {})
        self.assertEqual(counted['decisions'], {'adrs': 2, 'grilling_records': 1})
        self.assertEqual(counted['claims']['sections'], {'people': {'claims': 1, 'evidence': 1},
                                                         'timeline': {'claims': 2, 'evidence': 3}})

    def test_counts_pull_requests_only_from_their_merge_commits(self):
        read, paths = revision()
        self.assertEqual(build.metrics(read, paths, MERGES, {})['pull_requests'], {'merged': 2})

    def test_keeps_numbers_quoted_by_students_as_written(self):
        read, paths = revision()
        self.assertEqual(build.metrics(read, paths, MERGES, {})['quoted'], [
            {'who': 'Alef Keuffer', 'path': 'RETROSPECTIVE.md', 'line': 3,
             'text': 'I ran most of the agent sessions (2 of the 3 entries in agent-log/).',
             'excerpt': '2 of the 3 entries'}])

    def test_a_new_entry_at_a_later_revision_is_counted(self):
        read, paths = revision(**{'agent-log/2026-12-02-1500Z-later.md': '# Later\n'})
        self.assertEqual(build.metrics(read, paths, MERGES, {})['agent_log']['days']['2026-12-02'], 2)

    def test_a_quote_missing_at_the_revision_stops_the_build(self):
        read, paths = revision(**{'RETROSPECTIVE.md': '# Retrospective\n'})
        with self.assertRaisesRegex(SystemExit, 'Missing quote: 0 lines of RETROSPECTIVE.md hold "2 of the 3 entries"'):
            build.metrics(read, paths, MERGES, {})

    def test_a_quote_by_someone_outside_the_team_stops_the_build(self):
        quoted = [dict(QUOTED[0], who='Someone Else')]
        read, paths = revision(**{'showcase/process/metrics/quoted.json': json.dumps(quoted)})
        with self.assertRaisesRegex(SystemExit, "unknown student 'Someone Else'"):
            build.metrics(read, paths, MERGES, {})


def recorded_at(read, paths):
    return {claim['id']: build.cited_lines(claim, read) for claim in build.claims(read, paths)}


class ChangedEvidence(unittest.TestCase):
    def test_a_changed_cited_passage_names_its_claim_for_renewed_review(self):
        recorded = recorded_at(*revision())
        read, paths = revision(**{'agent-log/2026-12-02-0912Z-rust.md': '# Rust\n\n- runs on two real threads\n- tested\n'})
        state = build.review_state(build.claims(read, paths), read, recorded)
        self.assertEqual(state['changed'], {'timeline/rust': [
            'agent-log/2026-12-02-0912Z-rust.md:3 now "- runs on two real threads", '
            'reviewed as "- runs on real threads"']})

    def test_an_unrelated_edit_to_a_cited_file_needs_no_review(self):
        recorded = recorded_at(*revision())
        read, paths = revision(**{'agent-log/2026-12-02-0912Z-rust.md': '# Rust, renamed\n\n- runs on real threads\n- tested twice\n'})
        self.assertEqual(build.review_state(build.claims(read, paths), read, recorded),
                         {'changed': {}, 'stale': [], 'reviewed': 3, 'not_yet_reviewed': []})

    def test_a_passage_no_longer_found_names_its_claim(self):
        recorded = recorded_at(*revision())
        read, paths = revision(**{'agent-log/2026-11-26-1138Z-first.md': None})
        changed = build.review_state(build.claims(read, paths), read, recorded)['changed']
        self.assertEqual(sorted(changed), ['people/owner', 'timeline/first'])
        self.assertEqual(changed['people/owner'], ['agent-log/2026-11-26-1138Z-first.md: "Ada owner" on 0 lines'])

    def test_evidence_moved_to_another_file_names_its_claim(self):
        recorded = recorded_at(*revision())
        recorded['people/owner'] = [['RETROSPECTIVE.md', '- by the Ada owner']]
        read, paths = revision()
        self.assertEqual(build.review_state(build.claims(read, paths), read, recorded)['changed'], {'people/owner': [
            'agent-log/2026-11-26-1138Z-first.md cited, reviewed in RETROSPECTIVE.md']})

    def test_a_record_of_a_removed_claim_is_stale(self):
        recorded = dict(recorded_at(*revision()), **{'timeline/removed': []})
        read, paths = revision()
        self.assertEqual(build.review_state(build.claims(read, paths), read, recorded)['stale'], ['timeline/removed'])

    def test_a_new_claim_is_not_yet_reviewed(self):
        recorded = recorded_at(*revision())
        del recorded['people/owner']
        read, paths = revision()
        state = build.review_state(build.claims(read, paths), read, recorded)
        self.assertEqual((state['reviewed'], state['not_yet_reviewed']), (2, ['people/owner']))


def working_tree(path):
    file = REPO / path
    return file.read_text(encoding='utf-8') if file.is_file() else None


class WorkingTree(unittest.TestCase):
    def test_every_recorded_review_still_matches_its_cited_passages(self):
        paths = subprocess.check_output(['git', 'ls-files'], cwd=REPO, text=True).split('\n')
        state = build.review_state(build.claims(working_tree, paths), working_tree, build.recorded(working_tree))
        self.assertEqual(state['changed'], {}, 'review these claims again, then run build.py --record ID...')
        self.assertEqual(state['stale'], [], 'remove these records: their claims are gone')


class Fill(unittest.TestCase):
    def build_at(self, sha):
        folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, folder)
        (Path(folder) / 'index.html').write_text((HERE / 'index.html').read_text(encoding='utf-8'), encoding='utf-8')
        build.fill(folder, sha, '2026-12-16')
        return {path.name: path.read_bytes() for path in Path(folder).iterdir()}

    def test_writes_dated_revision_labelled_metrics_with_the_page(self):
        sha = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=REPO, text=True).strip()
        built = self.build_at(sha)
        data = json.loads(built['metrics.json'])
        self.assertEqual((data['revision'], data['date']), (sha, '2026-12-16'))
        page = built['index.html'].decode('utf-8')
        self.assertIn('Process evidence 2026-12-16 / %s' % sha[:7], page)
        self.assertIn('<a href="metrics.json" download>', page)

    def test_a_clean_rebuild_of_the_same_revision_is_identical(self):
        sha = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=REPO, text=True).strip()
        self.assertEqual(self.build_at(sha), self.build_at(sha))


if __name__ == '__main__':
    unittest.main()
