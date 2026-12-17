import unittest
from html.parser import HTMLParser
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SOURCE = 'https://github.com/Alef-Keuffer/liftbridge-controller/'
CITED = ('team', 'practices')
STATEMENTS = ('p', 'li', 'tr')


class Statements(HTMLParser):
    def __init__(self):
        super().__init__()
        self.section = None
        self.open = []
        self.found = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'section':
            self.section = attrs.get('id')
        elif self.section in CITED and tag in STATEMENTS:
            self.open.append({'section': self.section, 'text': '', 'links': []})
        elif tag == 'th' and self.open:
            self.open[-1]['heading'] = True
        elif tag == 'a' and self.open:
            self.open[-1]['links'].append(attrs.get('href', ''))

    def handle_endtag(self, tag):
        if tag == 'section':
            self.section = None
        elif tag in STATEMENTS and self.open:
            statement = self.open.pop()
            if not statement.get('heading'):
                self.found.append(statement)

    def handle_data(self, data):
        if self.open:
            self.open[-1]['text'] += data


def statements():
    parser = Statements()
    parser.feed((REPO / 'showcase/process/index.html').read_text(encoding='utf-8'))
    return parser.found


class TeamAndPractices(unittest.TestCase):
    def test_both_sections_have_statements(self):
        sections = {s['section'] for s in statements()}
        self.assertEqual(sections, set(CITED))

    def test_every_statement_cites_a_source(self):
        for statement in statements():
            with self.subTest(statement['text'].strip()[:60]):
                self.assertTrue(statement['links'], 'no cited source')

    def test_every_source_exists_in_the_repository(self):
        for statement in statements():
            for link in statement['links']:
                with self.subTest(link):
                    if not link.startswith('https://'):
                        target = (REPO / 'showcase/process' / link.split('#')[0]).resolve()
                    else:
                        self.assertTrue(link.startswith(SOURCE + 'blob/main/') or link.startswith(SOURCE + 'tree/main/'))
                        target = REPO / link.split('/main/', 1)[1].split('#')[0]
                    self.assertTrue(target.exists(), target)

    def test_team_names_each_owner_and_folder(self):
        team = ' '.join(s['text'] for s in statements() if s['section'] == 'team')
        for owner, folder in (('Alef Keuffer', 'ada/'), ('Diogo Ferreira', 'java/'), ('Luís Arruda', 'rust/')):
            with self.subTest(owner):
                self.assertIn(owner, team)
                self.assertIn(folder, team)

    def test_practices_cover_the_ticket(self):
        practices = ' '.join(s['text'] for s in statements() if s['section'] == 'practices').lower()
        for practice in ('oracle session', 'failing scenario', 'agent log', 'review', 'wave'):
            with self.subTest(practice):
                self.assertIn(practice, practices)


if __name__ == '__main__':
    unittest.main()
