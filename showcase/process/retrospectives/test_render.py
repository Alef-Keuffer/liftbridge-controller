import html
import re
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from render import accounts, fill, team_of  # noqa: E402

REPO = HERE.parent.parent.parent
SOURCE = (REPO / 'RETROSPECTIVE.md').read_text(encoding='utf-8')
TEAM = team_of((REPO / 'AGENT_LOG.md').read_text(encoding='utf-8'))
REVISION, DATE = '0123456789abcdef0123456789abcdef01234567', '2026-12-16'
PAGE = '<nav><a href="#diogo-ferreira">Diogo</a></nav><section id="accounts"></section>\n'


def words(text):
    return ' '.join(text.split())


def shown(rendered):
    return words(html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<p class="(?:byline|source)">.*?</p>', '', rendered))))


def unmarked(markdown):
    text = re.sub(r'^#+ |^- |^\d+\. ', '', markdown, flags=re.M)
    return words(re.sub(r'\*\*|`', '', re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', text)))


def render(page, markdown=SOURCE):
    warned = []
    return fill(page, markdown, TEAM, REVISION, DATE, warned.append), warned


class Accounts(unittest.TestCase):
    def test_the_accounts_hold_the_whole_retrospective_word_for_word(self):
        self.assertEqual(shown(accounts(SOURCE, TEAM, REVISION, DATE)), unmarked(SOURCE))

    def test_each_account_opens_with_its_own_heading_and_author(self):
        rendered = accounts(SOURCE, TEAM, REVISION, DATE)
        articles = re.findall(r'<article aria-labelledby="([^"]+)">\s*<h(\d) id="\1">([^<]+)</h\2>\s*<p class="byline">([^<]+)</p>',
                              rendered)
        self.assertEqual(articles, [
            ('retrospective', '2', 'Retrospective', 'By the team'),
            ('alef-keuffer', '3', 'Alef Keuffer', 'By Alef Keuffer'),
            ('diogo-ferreira', '3', 'Diogo Ferreira', 'By Diogo Ferreira'),
            ('luís-arruda', '3', 'Luís Arruda', 'By Luís Arruda'),
        ])
        self.assertIn('<h2 id="personal-reflections">Personal reflections</h2>', rendered)
        self.assertIn('<h4 id="what-i-would-change-the-prose-as-the-authority">', rendered)

    def test_markdown_becomes_lists_emphasis_code_and_links(self):
        rendered = accounts(SOURCE, TEAM, REVISION, DATE)
        self.assertIn('<li>it raised the speed to 20, the safe upper bound in TEST.md;</li>', rendered)
        self.assertIn('<ol>\n<li>A grilling session (<a href="https://github.com/mattpocock/skills/tree/main/skills/'
                      'engineering/grill-with-docs"><code>grill-with-docs</code></a>)', rendered)
        self.assertIn('<strong>Rust</strong> (<a href="%s%s/rust/"><code>rust/</code></a>)' % (
            'https://github.com/Alef-Keuffer/liftbridge-controller/blob/', REVISION), rendered)

    def test_the_accounts_name_their_revision_and_open_repository_links_at_it(self):
        rendered = accounts(SOURCE, TEAM, REVISION, DATE)
        blob = 'https://github.com/Alef-Keuffer/liftbridge-controller/blob/' + REVISION + '/'
        self.assertIn('<p class="source"><a href="%sRETROSPECTIVE.md">RETROSPECTIVE.md</a> at 2026-12-16 / 0123456</p>' % blob,
                      rendered)
        self.assertIn('href="%sSPEC.md"' % blob, rendered)
        ids = re.findall(r' id="([^"]+)"', rendered)
        self.assertEqual(len(set(ids)), len(ids))


class Points(unittest.TestCase):
    def test_a_point_quotes_its_one_line_and_opens_it_on_github_and_in_its_account(self):
        page, warned = render(PAGE + '<dd><a data-quote="needed dedicated review-fix sessions">Fix sessions</a></dd>')
        cited = re.search(r'<dd><details class="evidence">.*?</details></dd>', page).group(0)
        self.assertIn('<summary>Fix sessions <small>RETROSPECTIVE.md:109</small></summary>', cited)
        self.assertRegex(cited, r'<blockquote><code>RETROSPECTIVE\.md:109</code> .*<mark>needed dedicated review-fix sessions</mark>')
        self.assertIn('href="https://github.com/Alef-Keuffer/liftbridge-controller/blob/%s/RETROSPECTIVE.md?plain=1#L109"'
                      % REVISION, cited)
        self.assertIn('<a href="#diogo-ferreira">In Diogo Ferreira’s account</a>', cited)
        self.assertEqual(warned, [])

    def test_a_point_not_on_exactly_one_line_and_a_link_to_an_absent_heading_are_left_for_review(self):
        older = SOURCE[:SOURCE.index('### Diogo Ferreira')]
        page, warned = render(PAGE + '<dd><a data-quote="SPEC.md">Many</a></dd><dd><a data-quote="no such words">None</a></dd>',
                              older)
        self.assertNotRegex(page, r'data-quote|<dd>')
        self.assertRegex(warned[0], r'^Review "SPEC\.md": \d+ lines of RETROSPECTIVE\.md at 0123456 hold it; point left out$')
        self.assertEqual(warned[1], 'Review "no such words": 0 lines of RETROSPECTIVE.md at 0123456 hold it; point left out')
        self.assertEqual(warned[2:], ['Review #diogo-ferreira: no such heading at 0123456',
                                      'Review #mistakes-and-running-without-skills: no such heading at 0123456'])

    def test_every_point_and_link_of_the_page_resolves_in_the_current_retrospective(self):
        _, warned = render((HERE / 'index.html').read_text(encoding='utf-8'))
        self.assertEqual(warned, [], 'update each reworded data-quote in index.html')

    def test_a_page_with_no_accounts_section_is_refused(self):
        with self.assertRaisesRegex(ValueError, 'no <section id="accounts">'):
            render('<main></main>')


if __name__ == '__main__':
    unittest.main()
