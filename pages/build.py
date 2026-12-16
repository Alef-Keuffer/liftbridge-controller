"""Build the GitHub Pages artifact: the current site at its root and Classic,
the site as it was at the classic-baseline tag, at classic/ (grader experience,
Q15, Q16, Q52a). Both come from git, never from the working tree, so the artifact
holds committed files of site/ only: work kept outside site/ is never published.

Each half is stamped for its own deploy check (site/fresh.js): its top-level
pages and their own scripts and styles carry ?v=VERSION, and it gets its own
version.json, so a Classic page fetches classic/version.json.

Usage: python3 pages/build.py OUT VERSION
"""

import io
import re
import subprocess
import sys
import tarfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
CLASSIC = 'classic-baseline'  # an annotated tag on the baseline commit (grader experience, Q15)
OWN_FILE = re.compile(r'(href|src)="([a-z-]+\.(css|js))"')


def extract(ref, out):
    """Write the files of site/ at ref into out."""
    done = subprocess.run(['git', '-C', str(REPO), 'archive', '--format=tar', ref, 'site'],
                          capture_output=True)
    if done.returncode != 0:  # say why: a shallow clone lacks the tag
        raise SystemExit('git archive %s: %s' % (ref, done.stderr.decode('utf-8', 'replace').strip()))
    tar = done.stdout
    with tarfile.open(fileobj=io.BytesIO(tar)) as archive:
        for member in archive.getmembers():
            if member.isfile():
                path = out / Path(member.name).relative_to('site')
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(archive.extractfile(member).read())


def stamp(folder, version):
    """Stamp folder's top-level pages with version and write its version.json."""
    (folder / 'version.json').write_text('{"version": "%s"}\n' % version, encoding='utf-8')
    for page in folder.glob('*.html'):
        text = page.read_bytes().decode('utf-8')  # bytes, so line endings stay as committed
        text = OWN_FILE.sub(lambda m: '%s="%s?v=%s"' % (m.group(1), m.group(2), version), text)
        text = text.replace('<html lang="en">', '<html lang="en" data-version="%s">' % version)
        if 'data-version="%s"' % version not in text:
            raise SystemExit('%s: not stamped' % page)
        page.write_bytes(text.encode('utf-8'))


def build(out, version):
    out = Path(out)
    extract('HEAD', out)
    extract(CLASSIC, out / 'classic')
    stamp(out, version)
    stamp(out / 'classic', version)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    build(sys.argv[1], sys.argv[2])
