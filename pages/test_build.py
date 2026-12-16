"""Tests of build, the Pages artifact: the current site at its root and Classic,
the site as it was at the classic-baseline tag, at classic/ (grader experience,
Q15, Q52a). They read the repository's git history, so they need a full clone.
Run: python3 -m unittest discover pages
"""

import functools
import http.server
import re
import shutil
import subprocess
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

import build

BASELINE = '557a95fd29340d97494022704c0d8649a7b2194c'  # grader experience, Q15
VERSION = 'abc123def456'


def git(*args):
    return subprocess.run(['git', '-C', str(build.REPO)] + list(args), check=True,
                          capture_output=True).stdout


def tracked(ref):
    """{path below site/: bytes} of every file of site/ at ref."""
    names = git('ls-tree', '-r', '--name-only', ref, '--', 'site').decode().splitlines()
    return {n[len('site/'):]: git('show', ref + ':' + n) for n in names}


def files(folder):
    return {p.relative_to(folder).as_posix(): p.read_bytes() for p in folder.rglob('*') if p.is_file()}


def unstamped(name, data):
    if not name.endswith('.html'):
        return data
    return data.replace(b'?v=' + VERSION.encode(), b'').replace(
        b' data-version="' + VERSION.encode() + b'"', b'')


class Built(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.out = Path(cls.tmp.name) / 'artifact'
        build.build(cls.out, VERSION)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_pages_refuses_leftover_review_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / 'offline.css').touch()
            with self.assertRaisesRegex(SystemExit, 'empty'):
                build.build(tmp, VERSION)

    def test_nested_page_checks_its_own_version(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            nested = root / 'report'
            nested.mkdir()
            page = nested / 'index.html'
            page.write_text('<html lang="en"><script src="../assets/v2/app.min.js"></script>'
                            '<link href="https://example.org/theme.css">', encoding='utf-8')
            build.stamp(root, VERSION)
            text = page.read_text(encoding='utf-8')
            self.assertIn('../assets/v2/app.min.js?v=' + VERSION, text)
            self.assertIn('href="https://example.org/theme.css"', text)
            self.assertEqual((nested / 'version.json').read_bytes(), (root / 'version.json').read_bytes())

    def test_classic_tag_names_the_baseline(self):
        self.assertEqual(git('rev-parse', build.CLASSIC + '^{commit}').decode().strip(), BASELINE)

    def test_classic_is_the_baseline_tree_once_unstamped(self):
        built = files(self.out / 'classic')
        self.assertEqual(built.pop('version.json'), b'{"version": "%s"}\n' % VERSION.encode())
        baseline = tracked(BASELINE)
        self.assertEqual(sorted(built), sorted(baseline))
        for name, data in built.items():
            self.assertEqual(unstamped(name, data), baseline[name], name)

    def test_classic_pages_load_their_own_stamped_files(self):
        classic = self.out / 'classic'
        pages = sorted(classic.glob('*.html'))
        self.assertIn(classic / 'player.html', pages)
        for page in pages:
            text = page.read_text(encoding='utf-8')
            self.assertIn('<html lang="en" data-version="%s">' % VERSION, text, page.name)
            for ref in re.findall(r'(?:href|src)="([^"]*)"', text):
                if re.match(r'[a-z]+:|#|\?', ref):
                    continue  # another site, or this page itself
                path = ref.split('#')[0].split('?')[0]
                self.assertFalse(path.startswith('/') or '..' in path.split('/'), page.name + ': ' + ref)
                self.assertTrue((classic / path).is_file(), page.name + ': ' + ref)
                if re.fullmatch(r'[a-z-]+\.(css|js)', path):
                    self.assertTrue(ref.endswith('?v=' + VERSION), page.name + ': ' + ref)

    def test_classic_checks_its_own_version(self):
        # fresh.js asks for version.json relative to the page, so Classic reads classic/version.json.
        self.assertIn('fetch("version.json"', (self.out / 'classic' / 'fresh.js').read_text(encoding='utf-8'))
        self.assertTrue((self.out / 'classic' / 'version.json').is_file())

    def test_root_is_the_committed_site_and_nothing_else(self):
        built = files(self.out)
        self.assertEqual(built.pop('version.json'), b'{"version": "%s"}\n' % VERSION.encode())
        built = {n: d for n, d in built.items() if not n.startswith('classic/')}
        head = tracked('HEAD')
        self.assertEqual(sorted(built), sorted(head))
        for name, data in built.items():
            self.assertEqual(unstamped(name, data), head[name], name)

    def test_s1_deep_link_replays_from_classic_alone(self):
        # Only classic/ is served, at its address on Pages: no root file, redesigned or not.
        with tempfile.TemporaryDirectory() as tmp:
            shutil.copytree(str(self.out / 'classic'), str(Path(tmp) / 'liftbridge-controller' / 'classic'))
            handler = functools.partial(Quiet, directory=tmp)
            with http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
                threading.Thread(target=server.serve_forever, daemon=True).start()
                try:
                    self.replay_s1(server.server_address[1])
                finally:
                    server.shutdown()

    def replay_s1(self, port):
        base = 'http://127.0.0.1:%d/liftbridge-controller/classic/' % port
        page = get(base + 'player.html?run=s1_main#step=5').decode('utf-8')
        refs = [r for r in re.findall(r'(?:href|src)="([^"]*)"', page) if not re.match(r'[a-z]+:|#|\?', r)]
        # What the player fetches to replay S1 (site/player.html, site/fresh.js).
        refs += ['version.json', 'runs/index.json', 'runs/s1_main.json', 'runs/ids.json',
                 'runs/summary.json', 'runs/src/SPEC.md', 'runs/src/TEST.md',
                 'runs/src/scenarios/s1_main.txt', 'runs/src/scenarios/s1_main.expected.txt']
        for ref in refs:
            get(base + ref)
        with self.assertRaises(urllib.error.HTTPError) as missing:
            get('http://127.0.0.1:%d/liftbridge-controller/index.html' % port)
        missing.exception.close()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def get(url):
    with urllib.request.urlopen(url, timeout=10) as res:
        return res.read()


class Offline(unittest.TestCase):
    def test_changed_process_evidence_names_claim_for_review(self):
        # The first retrospective predates the reviewed account.
        with tempfile.TemporaryDirectory() as tmp:
            result = subprocess.run(['python3', str(build.REPO / 'pages/offline.py'), tmp,
                                     '--process', 'ecbf18fb4b1d20407cba4d8c8eb4b054b4b9c26f'],
                                    capture_output=True, text=True)
            self.assertIn('Review', result.stderr)
            self.assertIn('waiting car', result.stderr)

    def test_repeatable_review_with_nested_versions(self):
        with tempfile.TemporaryDirectory() as tmp:
            first, second = (Path(tmp) / name for name in ('first', 'second'))
            for folder in (first, second):
                subprocess.run(['python3', str(build.REPO / 'pages/offline.py'), str(folder),
                                '--process', BASELINE], check=True)
            overview = (first / 'overview/index.html').read_text(encoding='utf-8')
            self.assertIn('data-revision="%s"' % BASELINE, overview)
            self.assertIn('2026-12-16 / 557a95f', overview)
            self.assertEqual(files(first), files(second))
            version = git('rev-parse', 'HEAD').decode().strip()[:12]
            for section in ('overview', 'simulation', 'site'):
                page = (first / section / 'index.html').read_text(encoding='utf-8')
                self.assertIn('data-version="%s"' % version, page)
                self.assertEqual((first / section / 'version.json').read_text(encoding='utf-8'),
                                 '{"version": "%s"}\n' % version)
                for asset in re.findall(r'(?:src|href)="([^"]+\.(?:css|js)(?:\?[^"]*)?)"', page):
                    self.assertTrue(asset.endswith('?v=' + version), asset)
            self.assertIn('../overview/report.css?v=' + version,
                          (first / 'simulation/index.html').read_text(encoding='utf-8'))
            self.assertEqual(files(first / 'site/runs'), files(build.REPO / 'site/runs'))


if __name__ == '__main__':
    unittest.main()
