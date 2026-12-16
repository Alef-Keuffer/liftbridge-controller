"""Evidence excerpts: the one line of a document that holds a cited text, with its permalink (ADR-0016)."""

import html

GITHUB = 'https://github.com/Alef-Keuffer/liftbridge-controller'


def lines_holding(document, cited):
    """[(number, line)] of each line of document that holds cited."""
    return [(n, line) for n, line in enumerate(document.splitlines(), 1) if cited in line]


def excerpt_html(summary, label, day, commit, path, number, line, cited):
    """The evidence control beside a claim: the line holding cited, at commit, with its permalink."""
    return ('<details class="evidence">'
            '<summary>%s <small>%s %s / %s</small></summary>'
            '<blockquote><code>%s:%d</code> %s</blockquote>'
            '<a href="%s/blob/%s/%s?plain=1#L%d">Line %d on GitHub ↗</a></details>') % (
        summary, label, day, commit[:7], path, number,
        html.escape(line.strip()).replace(html.escape(cited), '<mark>%s</mark>' % html.escape(cited), 1),
        GITHUB, commit, path, number, number)
