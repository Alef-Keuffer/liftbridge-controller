import functools
import json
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
import offline as report

BASELINE = '557a95fd29340d97494022704c0d8649a7b2194c'
VERSION = 'abc123def456'


def git(*args):
    return subprocess.run(['git', '-C', str(build.REPO)] + list(args), check=True,
                          capture_output=True).stdout


def tracked(ref):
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
        cls.redesign = Path(cls.tmp.name) / 'redesign'
        build.build(cls.redesign, VERSION, 'redesign')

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
                    continue
                path = ref.split('#')[0].split('?')[0]
                self.assertFalse(path.startswith('/') or '..' in path.split('/'), page.name + ': ' + ref)
                self.assertTrue((classic / path).is_file(), page.name + ': ' + ref)
                if re.fullmatch(r'[a-z-]+\.(css|js)', path):
                    self.assertTrue(ref.endswith('?v=' + VERSION), page.name + ': ' + ref)

    def test_classic_checks_its_own_version(self):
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

    def test_switching_the_default_keeps_classic_unchanged(self):
        self.assertEqual(files(self.redesign / 'classic'), files(self.out / 'classic'))

    def test_redesign_opens_the_overview_and_keeps_every_site_address(self):
        self.assertIn('url=overview/', (self.redesign / 'index.html').read_text(encoding='utf-8'))
        pages = [name for name in tracked('HEAD') if '/' not in name and name.endswith('.html') and name != 'index.html']
        self.assertIn('player.html', pages)
        for name in pages:
            moved = (self.redesign / name).read_text(encoding='utf-8')
            self.assertIn('location.replace("site/%s" + location.search + location.hash)' % name, moved)
            self.assertTrue((self.redesign / 'site' / name).is_file(), name)

    def test_s1_deep_link_replays_from_classic_alone(self):
        for artifact in (self.out, self.redesign):
            with self.subTest(default=artifact.name):
                self.serve_classic_alone(artifact)

    def serve_classic_alone(self, artifact):
        with tempfile.TemporaryDirectory() as tmp:
            shutil.copytree(str(artifact / 'classic'), str(Path(tmp) / 'liftbridge-controller' / 'classic'))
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


REVIEWED = 'f0df2e7b74ff65101dde701c1064a1b792080685'
ARRIVAL_EXCERPT_MOVED = '96f683b7d41b40b9dd5be14ef4a53befe93cb620'
BEFORE_ARRIVAL_EXCERPT = '92351a5e5ab9b338c33e64cb2dc7c4e1d11decff'
CAPTURE = '66a6c80c9ef1fcd2043d3103434eb1a8ab281a86'
EVIDENCE = re.compile(r'<details class="evidence">.*?</details>', re.S)


def offline(out, process):
    return subprocess.run(['python3', str(build.REPO / 'showcase/build/offline.py'), str(out), '--process', process],
                          capture_output=True, text=True)


class Offline(unittest.TestCase):
    def test_each_claim_cites_its_excerpt_at_its_own_revision(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(offline(tmp, REVIEWED).returncode, 0)
            page = (Path(tmp) / 'overview/index.html').read_text(encoding='utf-8')
        blocks = EVIDENCE.findall(page)
        self.assertEqual(len(blocks), 4)
        p1 = next(b for b in blocks if 'P1' in b)
        self.assertIn('href="https://github.com/Alef-Keuffer/liftbridge-controller/blob/%s/SPEC.md?plain=1#L61"'
                      % CAPTURE, p1)
        self.assertIn('Capture 2026-12-11 / 66a6c80', p1)
        self.assertIn('SPEC.md:61', p1)
        self.assertIn('<mark>P1 · safety</mark> · ALWAYS when the span\'s position', p1)
        arrival = next(b for b in blocks if 'arrival order' in b)
        self.assertIn('blob/%s/RETROSPECTIVE.md?plain=1#L41"' % REVIEWED, arrival)
        self.assertIn('Process 2026-12-16 / f0df2e7', arrival)
        self.assertIn('RETROSPECTIVE.md:41', arrival)

    # Site polish, Q2a
    def test_each_excerpt_links_to_github_then_to_its_passage_in_context(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(offline(tmp, REVIEWED).returncode, 0)
            page = (Path(tmp) / 'overview/index.html').read_text(encoding='utf-8')
        links = {b.split('</summary>')[0]: re.findall(r'</blockquote>(.*)</details>', b, re.S)[0]
                 for b in EVIDENCE.findall(page)}
        github = 'https://github.com/Alef-Keuffer/liftbridge-controller/blob/'
        self.assertEqual(sorted(links.values()), sorted([
            '<a href="%s%s/SPEC.md?plain=1#L61">Line 61 on GitHub</a> · '
            '<a href="../specification/#src=SPEC.md:61:r&amp;tab=0">Read in context</a>' % (github, CAPTURE),
            '<a href="%s%s/TEST.md?plain=1#L90">Line 90 on GitHub</a> · '
            '<a href="../specification/#src=TEST.md:90:r&amp;tab=0">Read in context</a>' % (github, CAPTURE),
            '<a href="%s%s/RETROSPECTIVE.md?plain=1#L41">Line 41 on GitHub</a> · '
            '<a href="../process/retrospectives/#agents-mistakes-and-how-they-were-caught">Read in context</a>' % (github, REVIEWED),
            '<a href="%s%s/RETROSPECTIVE.md?plain=1#L15">Line 15 on GitHub</a> · '
            '<a href="../process/retrospectives/#what-didnt-work-well">Read in context</a>' % (github, REVIEWED),
        ]))

    # Verifies: D8, D10
    def test_documentation_only_rebuild_changes_process_evidence_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            reviewed, earlier = Path(tmp) / 'reviewed', Path(tmp) / 'earlier'
            self.assertEqual(offline(reviewed, REVIEWED).stderr, '')
            result = offline(earlier, ARRIVAL_EXCERPT_MOVED)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('Review', result.stderr)
            self.assertIn('RETROSPECTIVE.md:39', result.stderr)
            self.assertIn('waiting-car arrival order', result.stderr)
            before, after = files(reviewed), files(earlier)
            changed = sorted(name for name in before.keys() | after.keys() if before.get(name) != after.get(name))
            overview = 'overview/index.html'
            self.assertIn(overview, changed)
            self.assertIn('process/index.html', changed)
            self.assertEqual([name for name in changed if name != overview and not name.startswith('process/')], [])
            pages = [EVIDENCE.findall(d.decode('utf-8')) for d in (before[overview], after[overview])]
        captured = [[b for b in blocks if 'Capture ' in b] for blocks in pages]
        self.assertEqual(len(captured[0]), 2)
        self.assertEqual(captured[0], captured[1])
        arrival = next(b for b in pages[1] if 'arrival order' in b)
        self.assertIn('blob/%s/RETROSPECTIVE.md?plain=1#L39"' % ARRIVAL_EXCERPT_MOVED, arrival)
        self.assertIn('Process 2026-12-10 / 96f683b', arrival)

    def test_process_timeline_cites_every_committed_record_at_the_process_revision(self):
        records = json.loads((build.REPO / 'showcase/process/claims.json').read_text(encoding='utf-8'))
        with tempfile.TemporaryDirectory() as tmp:
            result = offline(tmp, 'HEAD')
            self.assertEqual(result.returncode, 0, result.stderr)
            page = (Path(tmp) / 'process/index.html').read_text(encoding='utf-8')
        head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=build.REPO, text=True).strip()
        blocks = EVIDENCE.findall(page)
        self.assertEqual(len(blocks), sum(len(record['evidence']) for record in records))
        self.assertTrue(all('/blob/%s/' % head in block for block in blocks))
        self.assertIn('Week of 30 November 2026', page)

    def test_new_section_is_discovered_copied_and_built(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, out = Path(tmp) / 'repo', Path(tmp) / 'out'
            pages = {'overview/index.html': '<script src="report.js"></script>',
                     'overview/report.js': '',
                     'demo/index.html': '<html lang="en"><head><script src="../overview/report.js"></script>'
                                        '<script src="https://cdnjs.cloudflare.com/ajax/libs/marked/1/marked.min.js">'
                                        '</script></head></html>',
                     'demo/people/index.html': '<html lang="en"><head></head></html>',
                     'demo/people/people.test.js': '',
                     'demo/build.py': 'import pathlib, sys\n'
                                      'pathlib.Path(sys.argv[1], "built.txt").write_text(" ".join(sys.argv[2:]))\n',
                     'notes/index.html': '<script src="../site/page.js"></script>'}
            for name, text in pages.items():
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                (root / name).write_text(text, encoding='utf-8')
            self.assertEqual(report.sections(root), ['demo', 'overview'])
            report.build_section(root / 'demo', out / 'demo', VERSION, REVIEWED, '2026-12-16')
            self.assertEqual(sorted(files(out / 'demo')), ['built.txt', 'index.html', 'people/index.html',
                                                           'people/version.json', 'version.json'])
            self.assertEqual((out / 'demo/built.txt').read_text(encoding='utf-8'), REVIEWED + ' 2026-12-16')
            nested = (out / 'demo/people/index.html').read_text(encoding='utf-8')
            self.assertIn('href="../../offline.css', nested)
            self.assertIn('src="../../site/fresh.js?v=' + VERSION, nested)
            self.assertIn('src="../vendor/marked.min.js', (out / 'demo/index.html').read_text(encoding='utf-8'))

    def test_section_whose_report_pages_are_all_nested_is_discovered(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            pages = {'overview/index.html': '<script src="report.js"></script>',
                     'overview/report.js': '',
                     'nested/page/index.html': '<script src="../../overview/report.js"></script>',
                     'deep/a/b/index.html': '<script src="../../../overview/report.js"></script>',
                     'notes/page/index.html': '<script src="../../site/page.js"></script>'}
            for name, text in pages.items():
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                (root / name).write_text(text, encoding='utf-8')
            self.assertEqual(report.sections(root), ['deep', 'nested', 'overview'])

    def test_nested_page_builds_run_on_their_copies_parents_first(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, out, ran = Path(tmp) / 'repo', Path(tmp) / 'out', Path(tmp) / 'ran.txt'
            script = ('import pathlib, sys\n'
                      'pathlib.Path(sys.argv[1], "built.txt").write_text(" ".join(sys.argv[2:]))\n'
                      'with open(%r, "a") as ran:\n'
                      '    ran.write(pathlib.Path(sys.argv[1]).name + "\\n")\n' % str(ran))
            for name in ('demo/index.html', 'demo/a/index.html', 'demo/a/b/index.html', 'demo/ab/index.html'):
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                (root / name).write_text('<html lang="en"><head></head></html>', encoding='utf-8')
            for name in ('demo/build.py', 'demo/a/build.py', 'demo/a/b/build.py', 'demo/ab/build.py'):
                (root / name).write_text(script, encoding='utf-8')
            report.build_section(root / 'demo', out / 'demo', VERSION, REVIEWED, '2026-12-16')
            self.assertEqual(ran.read_text(encoding='utf-8').split(), ['demo', 'a', 'b', 'ab'])
            for folder in ('demo', 'demo/a', 'demo/a/b', 'demo/ab'):
                self.assertEqual((out / folder / 'built.txt').read_text(encoding='utf-8'), REVIEWED + ' 2026-12-16')
            self.assertFalse(list(out.rglob('*.py')))

    def test_failing_nested_page_build_stops_the_build_naming_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, out = Path(tmp) / 'repo', Path(tmp) / 'out'
            (root / 'demo/a').mkdir(parents=True)
            (root / 'demo/index.html').write_text('<html lang="en"><head></head></html>', encoding='utf-8')
            (root / 'demo/a/build.py').write_text('raise SystemExit(1)\n', encoding='utf-8')
            with self.assertRaisesRegex(SystemExit, re.escape(str(root / 'demo/a/build.py')) + ' failed'):
                report.build_section(root / 'demo', out / 'demo', VERSION, REVIEWED, '2026-12-16')

    def test_missing_cited_file_stops_the_build(self):
        page = ('<p data-revision="%s"></p><a data-capture="NOTES.md" data-excerpt="P1">P1</a>' % REVIEWED)
        with self.assertRaisesRegex(SystemExit, 'Missing reference: 0 lines of NOTES.md at 66a6c80'):
            report.cite_evidence(page, REVIEWED, '2026-12-16', '../')

    def test_missing_reference_stops_the_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = offline(tmp, BEFORE_ARRIVAL_EXCERPT)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('RETROSPECTIVE.md at 92351a5', result.stderr)
        self.assertIn('waiting-car arrival order', result.stderr)

    def test_repeatable_review_with_nested_versions(self):
        with tempfile.TemporaryDirectory() as tmp:
            first, second = (Path(tmp) / name for name in ('first', 'second'))
            for folder in (first, second):
                subprocess.run(['python3', str(build.REPO / 'showcase/build/offline.py'), str(folder),
                                '--process', BASELINE], check=True)
            overview = (first / 'overview/index.html').read_text(encoding='utf-8')
            self.assertIn('data-revision="%s"' % BASELINE, overview)
            self.assertIn('2026-12-16 / 557a95f', overview)
            self.assertEqual(files(first), files(second))
            version = git('rev-parse', 'HEAD').decode().strip()[:12]
            pages = [page for section in report.sections() + ['site'] for page in (first / section).rglob('*.html')]
            for path in pages:
                page = path.read_text(encoding='utf-8')
                self.assertIn('data-version="%s"' % version, page)
                self.assertEqual((path.parent / 'version.json').read_text(encoding='utf-8'),
                                 '{"version": "%s"}\n' % version)
                for asset in re.findall(r'(?:src|href)="([^"]+\.(?:css|js)(?:\?[^"]*)?)"', page):
                    self.assertTrue(asset.endswith('?v=' + version), asset)
            self.assertIn('../overview/report.css?v=' + version,
                          (first / 'simulation/index.html').read_text(encoding='utf-8'))
            self.assertIn('model.js?v=' + version, (first / 'verification/model.html').read_text(encoding='utf-8'))
            self.assertEqual((first / 'verification/version.json').read_text(encoding='utf-8'),
                             '{"version": "%s"}\n' % version)
            self.assertEqual(files(first / 'site/runs'), files(build.REPO / 'site/runs'))


if __name__ == '__main__':
    unittest.main()
