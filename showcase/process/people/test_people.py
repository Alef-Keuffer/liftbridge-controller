import json
import re
import subprocess
import tempfile
import unittest
import urllib.parse
from pathlib import Path

import build

HERE = Path(__file__).resolve().parent
REPO = build.timeline.REPO
SHA = 'abcdef0123456789abcdef0123456789abcdef01'
PAGE = (HERE / 'index.html').read_text(encoding='utf-8')


def working_tree(path):
    file = REPO / path
    return file.read_text(encoding='utf-8') if file.is_file() else None


def tracked():
    return subprocess.check_output(['git', 'ls-files'], cwd=REPO, text=True).split('\n')


def claims():
    return json.loads((HERE / 'claims.json').read_text(encoding='utf-8'))


def render(records, page=PAGE):
    return build.render(page, records, working_tree, tracked(), SHA, '2026-12-16')


def slug(heading):
    return re.sub(r'[^\w -]', '', heading.strip().lower()).replace(' ', '-')


class Render(unittest.TestCase):
    # Verifies: ADR-0016
    def test_every_claim_fills_its_list_with_its_evidence_at_the_revision(self):
        records = claims()
        page = render(records)
        self.assertNotIn('<ol class="claims" data-place="alef/account"></ol>', page)
        self.assertEqual(page.count('<details class="evidence">'), sum(len(r['evidence']) for r in records))
        self.assertIn('<p class="source" id="people-source">Process evidence 2026-12-16 / abcdef0</p>', page)
        single = page[page.index('data-place="single/single"'):]
        self.assertIn('the group designates Ada/SPARK', single)

    def test_a_claim_with_no_list_stops_the_build(self):
        records = claims() + [dict(claims()[0], id='people/nowhere', place='nowhere/here')]
        with self.assertRaisesRegex(SystemExit, "people/nowhere: no list for place 'nowhere/here'"):
            render(records)

    def test_a_list_with_no_claim_stops_the_build(self):
        records = [r for r in claims() if r['place'] != 'luis/account']
        with self.assertRaisesRegex(SystemExit, "list 'luis/account' has no claim"):
            render(records)

    def test_a_claim_its_evidence_contradicts_stops_the_build(self):
        records = claims()
        records[0] = dict(records[0], lane='Go')
        with self.assertRaisesRegex(SystemExit, "Record 1: unknown lane 'Go'"):
            render(records)

    def test_a_revision_without_records_says_so_without_naming_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / 'index.html').write_text(PAGE, encoding='utf-8')
            build.fill(tmp, 'f0df2e7b74ff65101dde701c1064a1b792080685', '2026-12-16')
            page = (Path(tmp) / 'index.html').read_text(encoding='utf-8')
        self.assertIn(build.NO_RECORDS, page)
        self.assertNotIn('f0df2e7', page)


class Owners(unittest.TestCase):
    def owners(self):
        return re.findall(r'<article class="owner".*?</article>', PAGE, re.S)

    def test_each_owner_has_the_same_sections(self):
        sections = [re.findall(r'<h4>(.*?)</h4><ol class="claims" data-place="(\w+)/(\w+)"', owner)
                    for owner in self.owners()]
        self.assertEqual(len(sections), 3)
        shapes = [[(heading, topic) for heading, _, topic in owner] for owner in sections]
        self.assertEqual(shapes[0], shapes[1])
        self.assertEqual(shapes[0], shapes[2])

    def test_each_owner_claim_names_its_owner(self):
        names = {'alef': 'Alef Keuffer', 'diogo': 'Diogo Ferreira', 'luis': 'Luís Arruda'}
        for record in claims():
            owner = record['place'].split('/')[0]
            if owner in names:
                self.assertIn(names[owner], record['who'], record['id'])

    def test_account_links_point_at_headings_that_exist(self):
        for owner in self.owners():
            name = re.search(r'<h3 id="\w+-name">(.*?)</h3>', owner).group(1)
            for document, anchor in re.findall(r'/blob/main/([A-Z_]+\.md)#([^"]+)"', owner):
                headings = [slug(line.lstrip('#')) for line in working_tree(document).splitlines()
                            if line.startswith('#')]
                self.assertEqual(urllib.parse.unquote(anchor), slug(name))
                self.assertIn(slug(name), headings, document)


if __name__ == '__main__':
    unittest.main()
