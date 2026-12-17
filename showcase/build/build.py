"""Build the GitHub Pages artifact: the current site at its root and Classic,
the site as it was at the classic-baseline tag, at classic/ (grader experience,
Q15, Q16, Q52a). Both come from git, never from the working tree, so the artifact
holds committed files of site/ only: work kept outside site/ is never published.

With --default redesign, the redesigned report (offline.py) is at the root
instead, and each top-level page of the current site keeps its address by
moving to its copy under site/ with the same query and fragment (grader
experience, Q50). Classic stays at classic/ in both states, so switching the
default back needs no revert (Q54).

Each half is stamped for its own deploy check (site/fresh.js): its
pages and their own scripts and styles carry ?v=VERSION, and it gets its own
version.json, so a Classic page fetches classic/version.json.

Usage: python3 showcase/build/build.py OUT VERSION [--default classic|redesign]
"""

import argparse
import io
import re
import subprocess
import tarfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent.parent
CLASSIC = 'classic-baseline'
OWN_FILE = re.compile(r'(href|src)="((?!//)[\w./-]+\.(css|js))"')


def extract(ref, out):
    """Write the files of site/ at ref into out."""
    done = subprocess.run(['git', '-C', str(REPO), 'archive', '--format=tar', ref, 'site'],
                          capture_output=True)
    if done.returncode != 0:
        raise SystemExit('git archive %s: %s' % (ref, done.stderr.decode('utf-8', 'replace').strip()))
    tar = done.stdout
    with tarfile.open(fileobj=io.BytesIO(tar)) as archive:
        for member in archive.getmembers():
            if member.isfile():
                path = out / Path(member.name).relative_to('site')
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(archive.extractfile(member).read())


def write_version_files(page_dirs, version):
    for parent in page_dirs:
        (parent / 'version.json').write_text('{"version": "%s"}\n' % version, encoding='utf-8')


def stamp_assets(pages, version):
    for page in pages:
        text = page.read_bytes().decode('utf-8')  # bytes, so line endings stay as committed
        text = OWN_FILE.sub(lambda m: '%s="%s?v=%s"' % (m.group(1), m.group(2), version), text)
        text = text.replace('<html lang="en">', '<html lang="en" data-version="%s">' % version)
        if 'data-version="%s"' % version not in text:
            raise SystemExit('%s: not stamped' % page)
        page.write_bytes(text.encode('utf-8'))


def stamp(folder, version):
    pages = list(folder.rglob('*.html'))
    write_version_files({folder, *(page.parent for page in pages)}, version)
    stamp_assets(pages, version)


MOVED_PAGE = ('<!doctype html><meta charset="utf-8"><title>%(name)s</title>\n'
         '<script>location.replace("site/%(name)s" + location.search + location.hash)</script>\n'
         '<a href="site/%(name)s">%(name)s</a>\n')


def keep_site_addresses(out):
    """Write a page at each top-level address of the current site that moves to its copy under site/."""
    names = subprocess.check_output(['git', '-C', str(REPO), 'ls-tree', '--name-only', 'HEAD', 'site/'], text=True)
    for name in names.split():
        page = Path(name).name
        if page.endswith('.html') and page != 'index.html':
            (out / page).write_text(MOVED_PAGE % {'name': page}, encoding='utf-8')


def build(out, version, default='classic'):
    out = Path(out)
    if out.exists() and any(out.iterdir()):
        raise SystemExit('Choose an empty Pages output directory.')
    if default == 'redesign':
        import offline
        offline.generate(out, 'HEAD', version)
        keep_site_addresses(out)
    else:
        extract('HEAD', out)
        stamp(out, version)
    extract(CLASSIC, out / 'classic')
    stamp(out / 'classic', version)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(usage='python3 showcase/build/build.py OUT VERSION [--default classic|redesign]')
    parser.add_argument('out')
    parser.add_argument('version')
    parser.add_argument('--default', choices=('classic', 'redesign'), default='classic')
    args = parser.parse_args()
    build(args.out, args.version, args.default)
