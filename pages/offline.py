"""Generate a local report from the working tree and a reviewed process revision."""

import argparse
import html
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

from build import REPO, stamp
from timeline import excerpt_html, lines_holding, render

VENDOR = Path(__file__).resolve().parent / 'vendor'
CDN = re.compile(r'https://cdnjs.cloudflare.com/ajax/libs/[\w./-]+/([\w.-]+)')
CITED = re.compile(r'<a data-(capture|process)="([^"]+)" data-excerpt="([^"]+)">([^<]+)</a>')


def revision(ref):
    return subprocess.check_output(
        ['git', 'show', '-s', '--format=%H %cs', ref, '--'], cwd=REPO, text=True
    ).split()


def shown(commit, path):
    return subprocess.check_output(['git', 'show', commit + ':' + path], cwd=REPO, encoding='utf-8')


def cite_evidence(text, sha, date):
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
            found = lines_holding(read(path), cited)
        except (OSError, subprocess.CalledProcessError):
            found = []
        if len(found) != 1:
            raise SystemExit('Missing reference: %d lines of %s at %s hold "%s"' % (len(found), path, commit[:7], cited))
        number, line = found[0]
        if kind == 'process' and [quote for _, quote in lines_holding(shown(reviewed, path), cited)] != [line]:
            print('Review "%s": %s:%d at %s differs from %s' % (cited, path, number, commit[:7], reviewed[:7]),
                  file=sys.stderr)
        return excerpt_html(claim, label, day, commit, path, number, line, cited)

    text = CITED.sub(cite, text)
    if 'data-excerpt=' in text:
        raise SystemExit('Cited link not in the form <a data-capture|data-process="..." data-excerpt="...">')
    text = text.replace(reviewed, sha)
    return re.sub(r'(?<=data-process="RETROSPECTIVE.md">)[^<]+', date + ' / ' + sha[:7], text)


def process_timeline(text, sha, date):
    """ADR-0016. Fill the Process page's timeline from the records at the process revision sha."""
    def read(path):
        try:
            return subprocess.check_output(['git', 'show', sha + ':' + path], cwd=REPO, encoding='utf-8',
                                           stderr=subprocess.DEVNULL)
        except subprocess.CalledProcessError:
            return None

    records = read('process/timeline.json')
    if records is None:
        rendered = '<p>No timeline records at %s.</p>' % sha[:7]
    else:
        paths = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', sha], cwd=REPO, text=True).split('\n')
        rendered = render(json.loads(records), read, paths, sha, date)
    return re.sub(r'(?s)(<div id="timeline">).*?(</div>)', lambda m: m.group(1) + rendered + m.group(2), text, count=1)


def local_page(text, section):
    text = CDN.sub(r'../vendor/\1', text)
    assets = '<link rel="stylesheet" href="../offline.css">\n'
    if section != 'site':
        assets += '<script src="../site/fresh.js"></script>\n'
    return text.replace('</head>', assets + '</head>')


def localize_source_js(text, version):
    text = CDN.sub(r'../vendor/\1?v=' + version, text)
    hook = 'function link(a, path, line) {'
    return text.replace(hook, hook + '\n      a.classList.add("local-capture");')


def generate(out, process):
    sha, date = revision(process)
    version = revision('HEAD')[0][:12]
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise SystemExit('Choose an empty output directory.')
    shutil.copytree(VENDOR, out / 'vendor')
    css = (REPO / 'pages/offline.css').read_text(encoding='utf-8')
    (out / 'offline.css').write_text(css.replace('.woff2"', '.woff2?v=%s"' % version), encoding='utf-8')
    for section in ('overview', 'simulation', 'compare', 'verification', 'specification', 'traceability', 'site',
                    'process'):
        folder = out / section
        folder.mkdir()
        for source in (REPO / section).iterdir():
            if source.suffix not in ('.html', '.css', '.js') or source.name.endswith('.test.js'):
                continue
            text = source.read_text(encoding='utf-8')
            if source.suffix == '.html':
                text = local_page(text, section)
            if source.name == 'source.js':
                text = localize_source_js(text, version)
            if section == 'overview' and source.name == 'index.html':
                text = cite_evidence(text, sha, date)
            if section == 'process' and source.name == 'index.html':
                text = process_timeline(text, sha, date)
            (folder / source.name).write_text(text, encoding='utf-8')
        stamp(folder, version)
    shutil.copytree(REPO / 'site/runs', out / 'site/runs')
    (out / 'index.html').write_text('<meta http-equiv="refresh" content="0;url=overview/">\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--process', default='HEAD', help='reviewed main revision (default HEAD)')
    args = parser.parse_args()
    generate(args.out, args.process)
