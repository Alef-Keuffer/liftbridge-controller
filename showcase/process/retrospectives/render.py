"""Render RETROSPECTIVE.md, word for word, into the Retrospectives page (grader experience, Q35, Q42).

Python's standard library only, as the CI container has no node: the Markdown that RETROSPECTIVE.md
uses (ATX headings, one-line paragraphs and list items, **bold**, `code` and [links](url)).
"""

import html
import re

GITHUB = 'https://github.com/Alef-Keuffer/liftbridge-controller/blob/'
SECTION = re.compile(r'<section id="accounts">.*?</section>', re.S)
QUOTED = re.compile(r'<dd><a data-quote="([^"]+)">([^<]+)</a></dd>')
HEADING = re.compile(r'(#{1,6}) (.*)')
ITEM = re.compile(r'(?:(-)|\d+\.) (.*)')
INLINE = re.compile(r'`([^`]+)`|\[((?:`[^`]*`|[^\]])*)\]\(([^)\s]+)\)|\*\*(.+?)\*\*')
PERSONAL = 'Personal reflections'
TEAM = 'the team'


def team_of(agent_log):
    """The students named by the weekly overview's per-student headings."""
    return [line[4:].strip() for line in agent_log.splitlines() if line.startswith('### ')]


def slug(text):
    """GitHub's heading anchor, which the retrospective's own links use."""
    return re.sub(r'[^\w\- ]', '', text.lower()).replace(' ', '-')


def inline(text, blob):
    out, pos = [], 0
    for match in INLINE.finditer(text):
        out.append(html.escape(text[pos:match.start()], quote=False))
        pos = match.end()
        code, label, href, strong = match.groups()
        if code is not None:
            out.append('<code>%s</code>' % html.escape(code, quote=False))
        elif label is not None:
            target = href if re.match(r'https?:|#', href) else blob + href
            out.append('<a href="%s">%s</a>' % (html.escape(target), inline(label, blob)))
        else:
            out.append('<strong>%s</strong>' % inline(strong, blob))
    return ''.join(out) + html.escape(text[pos:], quote=False)


def blocks(markdown):
    """[(kind, depth or list tag, text or items)]: headings, paragraphs and lists."""
    found = []
    for line in markdown.splitlines():
        heading, item = HEADING.fullmatch(line), ITEM.fullmatch(line)
        tag = item and ('ul' if item.group(1) else 'ol')
        if heading:
            found.append(('heading', len(heading.group(1)), heading.group(2)))
        elif item and found and found[-1][:2] == ('list', tag):
            found[-1][2].append(item.group(2))
        elif item:
            found.append(('list', tag, [item.group(2)]))
        elif line.strip():
            found.append(('p', 0, line))
        elif found and found[-1][0] == 'list':
            found.append(('end', 0, ''))
    return [block for block in found if block[0] != 'end']


def accounts(markdown, team, revision, date):
    """The accounts section's HTML for markdown at revision of date: its source, then the shared
    retrospective and each student of team's reflection, each an article under its own heading
    and author. Raises ValueError on a repeated anchor."""
    blob = GITHUB + revision + '/'
    groups = [[TEAM, []]]
    for block in blocks(markdown):
        if block[0] == 'heading' and block[2] == PERSONAL:
            groups.append([None, []])
        elif block[0] == 'heading' and block[2] in team:
            groups.append([block[2], []])
        groups[-1][1].append(block)
    parts = []
    for author, part in groups:
        offset = (2 if author in (TEAM, None) else 3) - part[0][1]
        body = []
        for kind, depth, content in part:
            if kind == 'heading':
                body.append('<h%d id="%s">%s</h%d>\n' % (depth + offset, slug(content), inline(content, blob), depth + offset))
                if not body[1:] and author:
                    body.append('<p class="byline">By %s</p>\n' % author)
            elif kind == 'p':
                body.append('<p>%s</p>\n' % inline(content, blob))
            else:
                body.append('<%s>\n%s</%s>\n' % (depth, ''.join('<li>%s</li>\n' % inline(item, blob) for item in content), depth))
        text = ''.join(body)
        parts.append('<article aria-labelledby="%s">\n%s</article>\n' % (slug(part[0][2]), text) if author else text)
    rendered = ''.join(parts)
    ids = re.findall(r' id="([^"]+)"', rendered)
    repeated = [anchor for n, anchor in enumerate(ids) if anchor in ids[:n]]
    if repeated:
        raise ValueError('repeated anchor #' + repeated[0])
    return '<p class="source"><a href="%sRETROSPECTIVE.md">RETROSPECTIVE.md</a> at %s / %s</p>\n%s' % (
        blob, date, revision[:7], rendered)


def cite(lines, number, quote, claim, team, revision):
    """The evidence control for claim, whose quote is on line number of lines: the line with quote
    marked, the line on GitHub, and the account that holds it on this page."""
    headings = (HEADING.fullmatch(line) for line in reversed(lines[:number]))
    author = next((h.group(2) for h in headings if h and h.group(2) in team), None)
    account = ('<a href="#%s">In %s’s account</a>' % (slug(author), author) if author
               else '<a href="#retrospective">In the shared retrospective</a>')
    marked = html.escape(lines[number - 1].strip()).replace(html.escape(quote), '<mark>%s</mark>' % html.escape(quote), 1)
    return ('<dd><details class="evidence"><summary>%s <small>RETROSPECTIVE.md:%d</small></summary>'
            '<blockquote><code>RETROSPECTIVE.md:%d</code> %s</blockquote>'
            '<a href="%s%s/RETROSPECTIVE.md?plain=1#L%d">Line %d on GitHub ↗</a> · %s</details></dd>') % (
        claim, number, number, marked, GITHUB, revision, number, number, account)


def fill(page, markdown, team, revision, date, warn):
    """page with its accounts section filled from markdown at revision, and each summary point
    written <dd><a data-quote="text">claim</a></dd> replaced by its evidence control. A point whose
    text is not on exactly one line is left out, and an in-page link with no target kept;
    warn(message) names each for review. Raises ValueError when page has no accounts section."""
    if not SECTION.search(page):
        raise ValueError('no <section id="accounts"> in the page')
    lines = markdown.splitlines()

    def point(match):
        quote, claim = match.groups()
        held = [n for n, line in enumerate(lines, 1) if quote in line]
        if len(held) == 1:
            return cite(lines, held[0], quote, claim, team, revision)
        warn('Review "%s": %d lines of RETROSPECTIVE.md at %s hold it; point left out' % (quote, len(held), revision[:7]))
        return ''

    section = '<section id="accounts">\n%s</section>' % accounts(markdown, team, revision, date)
    filled = QUOTED.sub(point, SECTION.sub(lambda _: section, page, count=1))
    ids = set(re.findall(r' id="([^"]+)"', filled))
    for target in sorted(set(re.findall(r'href="#([^"]+)"', filled)) - ids):
        warn('Review #%s: no such heading at %s' % (target, revision[:7]))
    return filled
