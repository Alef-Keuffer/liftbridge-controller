"""Generate a local report from the working tree and a reviewed process revision."""

import argparse
import re
import shutil
import subprocess
from pathlib import Path

from build import REPO, stamp

VENDOR = Path(__file__).resolve().parent / 'vendor'
CDN = re.compile(r'https://cdnjs.cloudflare.com/ajax/libs/[\w./-]+/([\w.-]+)')


def revision(ref):
    return subprocess.check_output(
        ['git', 'show', '-s', '--format=%H %cs', ref, '--'], cwd=REPO, text=True
    ).split()


def generate(out, process):
    sha, date = revision(process)
    version = revision('HEAD')[0][:12]
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise SystemExit('Choose an empty output directory.')
    shutil.copytree(VENDOR, out / 'vendor')
    css = (REPO / 'pages/offline.css').read_text(encoding='utf-8')
    (out / 'offline.css').write_text(css.replace('.woff2"', '.woff2?v=%s"' % version), encoding='utf-8')
    for section in ('overview', 'simulation', 'site'):
        folder = out / section
        folder.mkdir()
        for source in (REPO / section).iterdir():
            if source.suffix not in ('.html', '.css', '.js') or source.name.endswith('.test.js'):
                continue
            text = source.read_text(encoding='utf-8')
            if source.suffix == '.html':
                text = CDN.sub(r'../vendor/\1', text)
                text = text.replace('</head>', '<link rel="stylesheet" href="../offline.css">\n</head>')
            if source.name == 'source.js':
                # The drawer loads Marked and Mermaid on demand, relative to the page.
                text = CDN.sub(r'../vendor/\1?v=' + version, text)
            if source.suffix == '.html' and section != 'site':
                text = text.replace('</head>', '<script src="../site/fresh.js"></script>\n</head>')
            if section == 'overview' and source.name == 'index.html':
                text = re.sub(r'data-revision="[a-f0-9]+"', 'data-revision="%s"' % sha, text)
                text = re.sub(r'(?<=data-process="RETROSPECTIVE.md">)[^<]+', date + ' / ' + sha[:7], text)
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
