"""Tests of capture_run: a language's one command, run and stamped with the commit SHA
it ran at, and the stamps read back at one SHA (Q7).
Run: python3 -m unittest discover site
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import capture
import capture_run

CROSSING = 'In(Road, SpanOccupied)\nIn(Road, SpanClear)\n'
ONTO = 'In(Road, SpanOccupied)  # 0 ms\n'
LANGUAGE = {language.name: language for language in capture.LANGUAGES}


def git_repo(root, files):
    """A git repository at `root` holding `files`, committed; its HEAD's SHA."""
    for args in (['init', '-q'], ['config', 'user.email', 't@t'], ['config', 'user.name', 't']):
        subprocess.run(['git', '-C', str(root), *args], check=True)
    for name, text in files.items():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_text(text, encoding='utf-8')
    (root / '.gitignore').write_text('target/\n', encoding='utf-8')
    subprocess.run(['git', '-C', str(root), 'add', '.'], check=True)
    subprocess.run(['git', '-C', str(root), 'commit', '-qm', 'base'], check=True)
    return subprocess.run(['git', '-C', str(root), 'rev-parse', 'HEAD'], check=True,
                          capture_output=True, text=True).stdout.strip()


def python(code):
    return (sys.executable, '-c', code)


WRITE_LOG = python("import pathlib; p = pathlib.Path('target/scenarios'); p.mkdir(parents=True); "
                   "(p / 's1.actual.txt').write_text('In(Road, SpanOccupied)  # 0 ms\\n')")


class RunLanguage(unittest.TestCase):
    """Q7: one run per implementation, stamped with the commit SHA it ran at, outside
    every tracked file (the target/ folders are build output)."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.sha = git_repo(self.root, {'java/pom.xml': 'x\n', 'scenarios/s1.expected.txt': CROSSING})

    def language(self, *commands):
        return LANGUAGE['java']._replace(commands=commands)

    def test_a_run_is_stamped_with_the_sha_the_command_and_its_exit_status(self):
        stamp = capture_run.run_language(self.language(WRITE_LOG), self.root)
        self.assertTrue((self.root / 'java' / 'target' / 'scenarios' / 's1.actual.txt').exists())
        saved = json.loads((self.root / 'java' / 'target' / capture_run.STAMP).read_text(encoding='utf-8'))
        self.assertEqual(saved, stamp)
        self.assertEqual((stamp['sha'], stamp['exit']), (self.sha, 0))
        self.assertEqual(stamp['command'], capture_run.command_text(self.language(WRITE_LOG)))
        self.assertLessEqual(stamp['started'], stamp['finished'])
        self.assertEqual(capture_run.uncommitted(['.'], self.root), '')  # no tracked file changed

    def test_a_failing_command_is_stamped_with_its_exit_status_and_stops_the_rest(self):
        marker = python("open('ran', 'w').close()")
        stamp = capture_run.run_language(self.language(WRITE_LOG, python('raise SystemExit(3)'), marker), self.root)
        self.assertEqual(stamp['exit'], 3)
        self.assertFalse((self.root / 'java' / 'ran').exists())

    def test_uncommitted_changes_to_the_folder_or_the_shared_scenarios_refuse_the_run(self):
        for path in ('java/pom.xml', 'scenarios/s1.expected.txt'):
            with self.subTest(path=path):
                original = (self.root / path).read_text(encoding='utf-8')
                (self.root / path).write_text('changed\n', encoding='utf-8')
                with self.assertRaisesRegex(capture_run.CaptureError, 'uncommitted'):
                    capture_run.run_language(self.language(WRITE_LOG), self.root)
                self.assertFalse((self.root / 'java' / 'target').exists())
                (self.root / path).write_text(original, encoding='utf-8')


class ReadStamps(unittest.TestCase):
    """Q7: one capture at one commit SHA; each folder's logs come from its stamped run."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for lang in capture.LANGUAGES:
            self.stamp(lang.name, 'abc123', 1000.0, 2000.0)
            self.log(lang.name, 's1.actual.txt', 1500.0)

    def stamp(self, name, sha, started, finished):
        (self.root / name / 'target').mkdir(parents=True, exist_ok=True)
        stamp = {'sha': sha, 'command': 'x', 'exit': 0, 'started': started, 'finished': finished}
        (self.root / name / 'target' / capture_run.STAMP).write_text(json.dumps(stamp), encoding='utf-8')

    def log(self, name, file, mtime):
        path = self.root / name / 'target' / 'scenarios' / file
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(ONTO, encoding='utf-8')
        os.utime(path, (mtime, mtime))

    def test_three_runs_at_one_sha_give_that_sha_and_each_stamp(self):
        sha, stamps = capture_run.read_stamps(self.root, capture.LANGUAGES)
        self.assertEqual(sha, 'abc123')
        self.assertEqual(sorted(stamps), ['ada', 'java', 'rust'])
        self.assertEqual(stamps['rust']['finished'], 2000.0)

    def test_a_mix_of_commit_shas_is_refused(self):
        self.stamp('rust', 'def456', 1000.0, 2000.0)
        with self.assertRaisesRegex(capture_run.CaptureError, r'mix of commit SHAs.*abc123.*def456'):
            capture_run.read_stamps(self.root, capture.LANGUAGES)

    def test_a_language_with_no_stamped_run_is_refused(self):
        (self.root / 'java' / 'target' / capture_run.STAMP).unlink()
        with self.assertRaisesRegex(capture_run.CaptureError, r'java.*--run java'):
            capture_run.read_stamps(self.root, capture.LANGUAGES)

    def test_a_log_written_before_or_after_its_stamped_run_is_refused(self):
        for mtime in (900.0, 2100.0):
            with self.subTest(mtime=mtime):
                self.log('java', 's2.actual.txt', mtime)
                with self.assertRaisesRegex(capture_run.CaptureError, r'java.*s2\.actual\.txt'):
                    capture_run.read_stamps(self.root, capture.LANGUAGES)

    def test_a_stamped_run_with_no_actual_log_is_refused(self):
        (self.root / 'ada' / 'target' / 'scenarios' / 's1.actual.txt').unlink()
        with self.assertRaisesRegex(capture_run.CaptureError, r'ada.*no \*\.actual\.txt'):
            capture_run.read_stamps(self.root, capture.LANGUAGES)


class Uncommitted(unittest.TestCase):
    """A capture copies files at the captured SHA, so it refuses changes not committed."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        git_repo(self.root, {'cited.md': 'x\n', 'other.md': 'x\n'})

    def test_a_changed_path_is_reported_and_a_clean_one_is_not(self):
        (self.root / 'cited.md').write_text('y\n', encoding='utf-8')
        self.assertIn('cited.md', capture_run.uncommitted(['cited.md'], self.root))
        self.assertEqual(capture_run.uncommitted(['other.md'], self.root), '')

    def test_no_paths_checks_nothing_not_the_whole_tree(self):
        (self.root / 'other.md').write_text('y\n', encoding='utf-8')
        self.assertEqual(capture_run.uncommitted([], self.root), '')


if __name__ == '__main__':
    unittest.main()
