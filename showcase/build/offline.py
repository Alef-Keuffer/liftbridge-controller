"""Generate a local report from the working tree and a reviewed process revision.

Each section of the report is discovered, copied whole and built by its own build.py (parallel tickets, Q2, Q9).
"""

import argparse
import html
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

from build import REPO, stamp
from excerpt import excerpt_html, lines_holding

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'process/retrospectives'))
from render import HEADING, slug  # noqa: E402

SHOWCASE = Path(__file__).resolve().parent.parent
VENDOR = Path(__file__).resolve().parent / 'vendor'
CDN = re.compile(r'https://cdnjs.cloudflare.com/ajax/libs/[\w./-]+/([\w.-]+)')
SCRIPT = re.compile(r'<script[^>]*\ssrc="([^"]+)"')
CITED = re.compile(r'<a data-(capture|process)="([^"]+)" data-excerpt="([^"]+)">([^<]+)</a>')


def revision(ref):
    return subprocess.check_output(
        ['git', 'show', '-s', '--format=%H %cs', ref, '--'], cwd=REPO, text=True
    ).split()


def shown(commit, path):
    return subprocess.check_output(['git', 'show', commit + ':' + path], cwd=REPO, encoding='utf-8')


def in_context(up, kind, path, document, number):
    """The site page that renders line number of document (site polish, Q2a): the Retrospectives page
    at the heading above it for RETROSPECTIVE.md, the inspector's rendered view at it for a captured file."""
    if kind == 'process' and path == 'RETROSPECTIVE.md':
        headings = (HEADING.fullmatch(line) for line in reversed(document.splitlines()[:number]))
        return '%sprocess/retrospectives/#%s' % (up, slug(next(h.group(2) for h in headings if h)))
    return '%sspecification/#src=%s:%d:r&tab=0' % (up, path, number) if kind == 'capture' else None


def cite_evidence(text, sha, date, up):
    """ADR-0016. Replace each cited link with its excerpt, pinned to its own revision:
    execution evidence to the capture, process evidence to the reviewed main revision sha.
    An excerpt missing at its revision stops the build; one that changed since the revision
    Overview was reviewed at is named for review."""
    reviewed = re.search(r'data-revision="([a-f0-9]+)"', text).group(1)
    capture = json.loads((REPO / 'site/runs/summary.json').read_text(encoding='utf-8'))
    sources = {'capture': ('Capture', capture['sha'], capture['date'],
                           lambda path: (REPO / 'site/runs/src' / path).read_text(encoding='utf-8')),
               'process': ('Process', sha, date, lambda path: shown(sha, path))}

    def cite(match):
        kind, path, cited, claim = match.group(1), match.group(2), html.unescape(match.group(3)), match.group(4)
        label, commit, day, read = sources[kind]
        try:
            document = read(path)
        except (OSError, subprocess.CalledProcessError):
            document = ''
        found = lines_holding(document, cited)
        if len(found) != 1:
            raise SystemExit('Missing reference: %d lines of %s at %s hold "%s"' % (len(found), path, commit[:7], cited))
        number, line = found[0]
        if kind == 'process' and [quote for _, quote in lines_holding(shown(reviewed, path), cited)] != [line]:
            print('Review "%s": %s:%d at %s differs from %s' % (cited, path, number, commit[:7], reviewed[:7]),
                  file=sys.stderr)
        return excerpt_html(claim, label, day, commit, path, number, line, cited,
                            in_context(up, kind, path, document, number))

    text = CITED.sub(cite, text)
    if 'data-excerpt=' in text:
        raise SystemExit('Cited link not in the form <a data-capture|data-process="..." data-excerpt="...">')
    text = text.replace(reviewed, sha)
    return re.sub(r'(?<=data-process="RETROSPECTIVE.md">)[^<]+', date + ' / ' + sha[:7], text)


def sections(root=SHOWCASE):
    """The folders of root holding a page, at any depth, that loads overview/report.js."""
    report = (root / 'overview/report.js').resolve()
    return sorted(folder.name for folder in root.iterdir() if folder.is_dir() and any(
        (page.parent / src).resolve() == report
        for page in folder.rglob('*.html') for src in SCRIPT.findall(page.read_text(encoding='utf-8'))))


def local_page(text, up, fresh):
    text = CDN.sub(up + r'vendor/\1', text)
    assets = '<link rel="stylesheet" href="%soffline.css">\n<link rel="icon" href="%sfavicon.svg">\n' % (up, up)
    if fresh:
        assets += '<script src="%ssite/fresh.js"></script>\n' % up
    return text.replace('</head>', assets + '</head>')


def localize_source_js(text, version):
    text = CDN.sub(r'../vendor/\1?v=' + version, text)
    hook = 'function link(a, path, line) {'
    return text.replace(hook, hook + '\n      a.classList.add("local-capture");')


def copy_pages(source, folder, version, sha, date, fresh=True, recursive=True):
    """Copy the pages, scripts and styles of source into folder, rewritten to work offline."""
    for path in sorted(source.rglob('*') if recursive else source.iterdir()):
        if path.suffix not in ('.html', '.css', '.js') or path.name.endswith('.test.js'):
            continue
        target = folder / path.relative_to(source)
        target.parent.mkdir(parents=True, exist_ok=True)
        text = path.read_text(encoding='utf-8')
        if path.suffix == '.html':
            up = '../' * len(target.relative_to(folder.parent).parts[:-1])
            text = local_page(text, up, fresh)
            if 'data-excerpt=' in text:
                text = cite_evidence(text, sha, date, up)
        if path.name == 'source.js':
            text = localize_source_js(text, version)
        target.write_text(text, encoding='utf-8')


def build_section(source, folder, version, sha, date):
    """Copy a section with its sub-folders, run each build.py in it on its copied folder,
    parents before children, then stamp it."""
    copy_pages(source, folder, version, sha, date)
    parents_first = sorted(source.rglob('build.py'), key=lambda path: path.parent.parts)
    for script in parents_first:
        page = folder / script.parent.relative_to(source)
        done = subprocess.run([sys.executable, str(script), str(page), sha, date])
        if done.returncode != 0:
            raise SystemExit('%s failed' % script)
    stamp(folder, version)


def generate(out, process, version=None):
    sha, date = revision(process)
    version = version or revision('HEAD')[0][:12]
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise SystemExit('Choose an empty output directory.')
    shutil.copytree(VENDOR, out / 'vendor')
    css = (SHOWCASE / 'build/offline.css').read_text(encoding='utf-8')
    (out / 'offline.css').write_text(css.replace('.woff2"', '.woff2?v=%s"' % version), encoding='utf-8')
    shutil.copy(SHOWCASE / 'build/favicon.svg', out / 'favicon.svg')
    for section in sections():
        build_section(SHOWCASE / section, out / section, version, sha, date)
    copy_pages(REPO / 'site', out / 'site', version, sha, date, fresh=False, recursive=False)
    stamp(out / 'site', version)
    shutil.copytree(REPO / 'site/runs', out / 'site/runs')
    (out / 'index.html').write_text('<link rel="icon" href="favicon.svg">\n<meta http-equiv="refresh" content="0;url=overview/">\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--process', default='HEAD', help='reviewed main revision (default HEAD)')
    args = parser.parse_args()
    generate(args.out, args.process)
