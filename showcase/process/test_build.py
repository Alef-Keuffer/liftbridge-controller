import copy
import json
import unittest

import build

DOCUMENTS = {
    'AGENT_LOG.md': '# Agent log\n'
                    '| 12-02 | Luís Arruda | Claude Code | none | #25: Build the Rust skeleton | accepted |\n'
                    '### Alef Keuffer\n### Luís Arruda\n',
    'SPEC.md': '| P1 | safety | ALWAYS |\n        Confirming --> Passing: T19 ChannelOccupied\n',
    'TEST.md': '| S1 | main |\n',
    'RETROSPECTIVE.md': 'the Rust skeleton started on 2026-12-02, before they were frozen.\n'
                        'the skeleton went stale.\nthe skeleton went stale.\n',
    'agent-log/2026-12-02-0912Z-rust-skeleton.md': '- **Goal:** Issue #25: every scenario runs end to end.\n',
    'agent-log/2026-12-03-1100Z-a.md': '',
    'agent-log/2026-12-03-1200Z-b.md': '',
    'docs/adr/0012-tla-model.md': '# TLA+\n',
}

RUST = {
    'id': 'timeline/rust-skeleton',
    'date': '2026-12-02',
    'claim': 'The Rust skeleton started before the freeze (#25).',
    'who': ['Luís Arruda'],
    'lane': 'Rust',
    'ids': ['ADR-0012', 'S1'],
    'evidence': [{'path': 'agent-log/2026-12-02-0912Z-rust-skeleton.md', 'excerpt': 'every scenario runs end to end'},
                 {'path': 'RETROSPECTIVE.md', 'excerpt': 'started on 2026-12-02'},
                 {'path': 'AGENT_LOG.md', 'excerpt': '#25: Build the Rust skeleton'}],
}


def problems(change):
    record = copy.deepcopy(RUST)
    change(record)
    return build.check([record], DOCUMENTS.get, sorted(DOCUMENTS))


class Check(unittest.TestCase):
    def test_a_supported_record_passes(self):
        self.assertEqual(build.check([RUST], DOCUMENTS.get, sorted(DOCUMENTS)), [])

    def test_absent_field_is_rejected(self):
        self.assertEqual(problems(lambda r: r.pop('who')), ['Record 1: absent who'])

    def test_absent_claim_id_is_rejected(self):
        self.assertEqual(problems(lambda r: r.pop('id')), ['Record 1: absent id'])

    def test_claim_id_not_of_the_form_section_slug_is_rejected(self):
        for id in ('rust-skeleton', 'timeline/', '/rust', 'Timeline/rust', 'timeline/Rust', 'timeline/rust skeleton',
                   'timeline/rust--skeleton', 'timeline/rust/skeleton', 7):
            with self.subTest(id=id):
                self.assertEqual(problems(lambda r: r.update(id=id)), ['Record 1: id %r is not <section>/<slug>' % id])

    def test_two_claims_sharing_an_id_are_rejected(self):
        other = dict(FREEZE, id=RUST['id'])
        self.assertEqual(build.check([RUST, other], DOCUMENTS.get, sorted(DOCUMENTS)),
                         ["Record 2: duplicate id 'timeline/rust-skeleton'"])

    def test_invalid_dates_are_rejected(self):
        for date in ('2026-13-01', '2026-12-1', '20261202', 'yesterday', 20261202):
            with self.subTest(date=date):
                self.assertEqual(problems(lambda r: r.update(date=date)), ['Record 1: invalid date %r' % date])

    def test_unknown_student_and_lane_are_rejected(self):
        self.assertEqual(problems(lambda r: r.update(who=['Luis'], lane='Go')),
                         ["Record 1: unknown student 'Luis'", "Record 1: unknown lane 'Go'"])

    def test_invalid_or_absent_ids_are_rejected(self):
        self.assertEqual(problems(lambda r: r.update(ids=['ADR-0099', 'P2', 'Q5', 'S1'])),
                         ["Record 1: unresolved id 'ADR-0099'", "Record 1: unresolved id 'P2'",
                          "Record 1: unresolved id 'Q5'"])

    def test_transitions_resolve_from_the_state_diagrams(self):
        self.assertEqual(problems(lambda r: r.update(ids=['T19', 'T21', 'T1'])),
                         ["Record 1: unresolved id 'T21'", "Record 1: unresolved id 'T1'"])

    def test_unresolved_references_are_rejected(self):
        def cite(evidence):
            return lambda r: r.update(evidence=[evidence])
        self.assertEqual(problems(cite({'path': 'NOTES.md', 'excerpt': 'skeleton'})),
                         ['Record 1: unresolved reference: 0 lines of NOTES.md hold "skeleton"'])
        self.assertEqual(problems(cite({'path': 'RETROSPECTIVE.md', 'excerpt': 'went stale'})),
                         ['Record 1: unresolved reference: 2 lines of RETROSPECTIVE.md hold "went stale"'])
        self.assertEqual(problems(cite({'path': 'RETROSPECTIVE.md'})),
                         ['Record 1: absent evidence path or excerpt'])

    def test_a_date_the_evidence_contradicts_is_rejected(self):
        self.assertEqual(problems(lambda r: r.update(date='2026-12-03')), [
            'Record 1: date 2026-12-03 contradicts agent-log/2026-12-02-0912Z-rust-skeleton.md:1 (2026-12-02)',
            'Record 1: date 2026-12-03 contradicts RETROSPECTIVE.md:1 (2026-12-02)',
            'Record 1: date 2026-12-03 contradicts AGENT_LOG.md:2 (2026-12-02)'])

    def test_a_number_without_its_count_is_rejected(self):
        self.assertEqual(problems(lambda r: r.update(claim='The Rust skeleton ran 19 scenarios (#25, S1, ADR-0012).')),
                         ['Record 1: unsupported count 19'])

    def test_a_count_the_revision_does_not_support_is_rejected(self):
        def counted(value, claim):
            return lambda r: r.update(claim=claim, count={'value': value, 'log_entries_on': '2026-12-03'})
        self.assertEqual(problems(counted(2, 'Agents ran 2 logged sessions that day.')), [])
        self.assertEqual(problems(counted(3, 'Agents ran 3 logged sessions that day.')),
                         ['Record 1: unsupported count 3: 2 agent-log entries dated 2026-12-03'])
        self.assertEqual(problems(counted(2, 'Agents ran logged sessions that day.')),
                         ['Record 1: the claim must state the count 2 once'])


SHA = 'abcdef0123456789abcdef0123456789abcdef01'
FREEZE = {'id': 'timeline/pre-freeze-gate', 'date': '2026-12-06', 'claim': 'The pre-freeze gate froze the state machines.', 'who': ['Alef Keuffer'],
          'lane': 'Shared', 'evidence': [{'path': 'SPEC.md', 'excerpt': 'ALWAYS'}]}


class Render(unittest.TestCase):
    def setUp(self):
        self.page = build.render([FREEZE, RUST], DOCUMENTS.get, sorted(DOCUMENTS), SHA, '2026-12-16')

    def test_work_of_one_week_shows_side_by_side_by_lane(self):
        weeks = self.page.split('<section class="week"')[1:]
        self.assertEqual(len(weeks), 1)
        self.assertIn('Week of 30 November 2026', weeks[0])
        self.assertLess(weeks[0].index('data-lane="Shared"'), weeks[0].index('data-lane="Rust"'))
        self.assertIn('<time datetime="2026-12-02">2 December</time>', weeks[0])
        self.assertIn('<time datetime="2026-12-06">6 December</time>', weeks[0])

    def test_each_claim_has_its_attribution_ids_and_evidence_at_the_revision(self):
        rust = self.page[self.page.index('data-lane="Rust"'):]
        self.assertIn('<p class="claim">The Rust skeleton started before the freeze (#25).</p>', rust)
        self.assertIn('Luís Arruda', rust)
        self.assertIn('<code>ADR-0012</code> <code>S1</code>', rust)
        self.assertIn('<small>Process 2026-12-16 / abcdef0</small>', rust)
        self.assertIn('<code>RETROSPECTIVE.md:1</code> the Rust skeleton <mark>started on 2026-12-02</mark>, before', rust)
        self.assertIn('href="https://github.com/Alef-Keuffer/liftbridge-controller/blob/%s/RETROSPECTIVE.md?plain=1#L1"' % SHA, rust)

    def test_the_timeline_names_its_process_revision(self):
        self.assertTrue(self.page.startswith('<p class="source">Process evidence 2026-12-16 / abcdef0</p>'))

    def test_records_with_problems_stop_the_build(self):
        with self.assertRaisesRegex(SystemExit, 'Record 1: unknown lane'):
            build.render([dict(RUST, lane='Go')], DOCUMENTS.get, sorted(DOCUMENTS), SHA, '2026-12-16')


class Attribution(unittest.TestCase):
    def test_who_must_list_students(self):
        self.assertEqual(problems(lambda r: r.update(who='Luís Arruda')), ['Record 1: who must list students'])


class ClaimFiles(unittest.TestCase):
    def test_every_committed_claim_id_is_well_formed_and_unique_across_sections(self):
        process = build.REPO / 'showcase/process'
        files = sorted(process.rglob('claims.json'))
        self.assertIn(process / 'claims.json', files)
        claims = [claim for path in files for claim in json.loads(path.read_text(encoding='utf-8'))]
        self.assertEqual(build.check_ids(claims), [])

    def test_each_claim_id_names_the_section_whose_file_holds_it(self):
        process = build.REPO / 'showcase/process'
        for path in sorted(process.rglob('claims.json')):
            section = 'timeline' if path.parent == process else path.parent.relative_to(process).as_posix()
            for claim in json.loads(path.read_text(encoding='utf-8')):
                self.assertEqual(claim['id'].split('/')[0], section, path)
