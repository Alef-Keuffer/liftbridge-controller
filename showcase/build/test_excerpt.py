import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from excerpt import excerpt_html, line_html  # noqa: E402

BLOB = 'https://github.com/o/r/blob/abc/docs/'


class LineHtml(unittest.TestCase):
    def test_inline_markdown_is_rendered(self):
        self.assertEqual(line_html('See **ADR** and `x < y`, [it](adr/1.md).', 'ADR', BLOB),
                         'See <strong><mark>ADR</mark></strong> and <code>x &lt; y</code>, '
                         '<a href="https://github.com/o/r/blob/abc/docs/adr/1.md">it</a>.')

    def test_list_heading_and_quote_markers_are_dropped(self):
        self.assertEqual(line_html('  - **Q3** held', 'held', BLOB), '<strong>Q3</strong> <mark>held</mark>')
        self.assertEqual(line_html('12. step', 'step', BLOB), '<mark>step</mark>')
        self.assertEqual(line_html('### Week 2', 'Week', BLOB), '<mark>Week</mark> 2')
        self.assertEqual(line_html('> quoted', 'quoted', BLOB), '<mark>quoted</mark>')

    def test_table_row_shows_its_cells_not_its_pipes(self):
        self.assertEqual(line_html('| P1 | `a \\| b` | ok |', 'ok', BLOB),
                         'P1 · <code>a | b</code> · <mark>ok</mark>')

    def test_cited_cells_are_marked_as_their_row_shows_them(self):
        self.assertEqual(line_html('| P1 | safety | text |', '| P1 | safety |', BLOB),
                         '<mark>P1 · safety</mark> · text')

    def test_cited_markdown_is_marked_as_rendered(self):
        self.assertEqual(line_html('a **b c** d', '**b c**', BLOB), 'a <mark><strong>b c</strong></mark> d')

    def test_mark_never_lands_inside_a_tag(self):
        self.assertEqual(line_html('[adr](adr/1.md) adr', 'adr', BLOB),
                         '<a href="https://github.com/o/r/blob/abc/docs/adr/1.md"><mark>adr</mark></a> adr')

    def test_mark_never_splits_an_entity(self):
        self.assertEqual(line_html('a < b lt', 'lt', BLOB), 'a &lt; b <mark>lt</mark>')

    def test_cited_text_that_straddles_syntax_is_left_unmarked(self):
        self.assertEqual(line_html('a **b c** d', 'c** d', BLOB), 'a <strong>b c</strong> d')

    def test_cited_text_with_its_marker_is_marked(self):
        self.assertEqual(line_html('- **Caught by:** review', '- **Caught by:** review', BLOB),
                         '<mark><strong>Caught by:</strong> review</mark>')
        self.assertEqual(line_html('### Week 2', '### Week 2', BLOB), '<mark>Week 2</mark>')

    def test_in_page_links_go_to_here(self):
        self.assertEqual(line_html('[up](#top)', 'up', BLOB), '<a href="#top"><mark>up</mark></a>')
        self.assertEqual(line_html('[up](#top)', 'up', BLOB, 'https://x/d.md'), '<a href="https://x/d.md#top"><mark>up</mark></a>')

    def test_excerpt_links_resolve_against_the_documents_folder(self):
        control = excerpt_html('Claim', 'Process', '2026-12-01', 'abc', 'docs/x.md', 3, '- see [y](y.md)', 'see')
        self.assertIn('<blockquote><code>docs/x.md:3</code> <mark>see</mark> '
                      '<a href="https://github.com/Alef-Keuffer/liftbridge-controller/blob/abc/docs/y.md">y</a></blockquote>',
                      control)


if __name__ == '__main__':
    unittest.main()
