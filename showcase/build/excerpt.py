"""Evidence excerpts: the one line of a document that holds a cited text, with its permalink (ADR-0016)."""

import html
import posixpath
import re

GITHUB = 'https://github.com/Alef-Keuffer/liftbridge-controller'
INLINE = re.compile(r'`([^`]+)`|\[((?:`[^`]*`|[^\]])*)\]\(([^)\s]+)\)|\*\*(.+?)\*\*')
MARKER = re.compile(r'(?:>\s*)*(?:#{1,6} |(?:[-*+]|\d+\.) )?(.*)')
ROW = re.compile(r'\|(.*)\|')
PIPE = re.compile(r'(?<!\\)\|')


def inline(text, blob, here=''):
    """text's HTML, its `code`, **bold** and [links](url) rendered: a link relative to blob, the URL
    of its document's folder, an in-page one to the page at here, an absolute one as it is."""
    out, pos = [], 0
    for match in INLINE.finditer(text):
        out.append(html.escape(text[pos:match.start()], quote=False))
        pos = match.end()
        code, label, href, strong = match.groups()
        if code is not None:
            out.append('<code>%s</code>' % html.escape(code, quote=False))
        elif label is not None:
            target = href if re.match(r'https?:', href) else (here if href[0] == '#' else blob) + href
            out.append('<a href="%s">%s</a>' % (html.escape(target), inline(label, blob, here)))
        else:
            out.append('<strong>%s</strong>' % inline(strong, blob, here))
    return ''.join(out) + html.escape(text[pos:], quote=False)


def cells(row, blob, here=''):
    """The cells of a table row, or of a run of its cells, as inline renders them, between ' · '."""
    found = [cell.strip().replace('\\|', '|') for cell in PIPE.split(row)]
    return ' · '.join(inline(cell, blob, here) for cell in found[found[0] == '':len(found) - (found[-1] == '')])


def line_html(line, cited, blob, here=''):
    """line's HTML as inline renders it, without its quote, heading or list marker, a table row as
    its cells, and the first cited text outside a tag or entity in <mark>; unmarked when the rendered cited
    text is not in it whole (site polish, Q2a)."""
    text, cited = (MARKER.fullmatch(part.strip()).group(1) for part in (line, cited))
    shown = cells if ROW.fullmatch(text) else inline
    rendered, needle = shown(text, blob, here), shown(cited, blob, here)
    at = rendered.find(needle)
    while needle and at >= 0 and (rendered.rfind('<', 0, at) > rendered.rfind('>', 0, at)
                                  or rendered.rfind('&', 0, at) > rendered.rfind(';', 0, at)):
        at = rendered.find(needle, at + 1)
    if not needle or at < 0:
        return rendered
    return '%s<mark>%s</mark>%s' % (rendered[:at], needle, rendered[at + len(needle):])


def lines_holding(document, cited):
    """[(number, line)] of each line of document that holds cited."""
    return [(n, line) for n, line in enumerate(document.splitlines(), 1) if cited in line]


def excerpt_html(summary, label, day, commit, path, number, line, cited, context=None):
    """The evidence control beside a claim: the line holding cited, at commit, with its permalink,
    then a "Read in context" link to context, the site page rendering it, when given (site polish, Q2a)."""
    folder = posixpath.dirname(path)
    blob = '%s/blob/%s/%s' % (GITHUB, commit, folder + '/' if folder else '')
    here = '%s/blob/%s/%s' % (GITHUB, commit, path)
    context_link = ' · <a href="%s">Read in context</a>' % html.escape(context) if context else ''
    return ('<details class="evidence">'
            '<summary>%s <small>%s %s / %s</small></summary>'
            '<blockquote><code>%s:%d</code> %s</blockquote>'
            '<a href="%s/blob/%s/%s?plain=1#L%d">Line %d on GitHub</a>%s</details>') % (
        summary, label, day, commit[:7], path, number, line_html(line, cited, blob, here),
        GITHUB, commit, path, number, number, context_link)
