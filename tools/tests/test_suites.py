"""Tests of the test discovery that ./check and ci.yml share.

Run: python3 -m unittest discover tools/tests
"""
import unittest
from contextlib import redirect_stderr
from io import StringIO

import suites


def members(paths):
    return {suite.name: suite.files for suite in suites.suites(paths)}


class DiscoveryTest(unittest.TestCase):
    def test_nested_node_tests_are_found_by_name(self):
        found = members(['site/page.test.js', 'showcase/simulation/s3-race/s3-race-core.test.js',
                         'showcase/simulation/s3-race/browser.test.js', 'showcase/simulation/replay-ada.browser.test.js'])
        self.assertEqual(found['node-units'], ['showcase/simulation/s3-race/s3-race-core.test.js', 'site/page.test.js'])
        self.assertEqual(found['browser'], ['showcase/simulation/replay-ada.browser.test.js',
                                            'showcase/simulation/s3-race/browser.test.js'])

    def test_a_python_test_in_a_new_folder_is_its_own_suite(self):
        found = members(['safetycheck/test_safetycheck.py', 'newtool/deep/test_newtool.py', 'newtool/deep/helper.py'])
        self.assertEqual(found, {'safetycheck': ['safetycheck/test_safetycheck.py'],
                                 'newtool-deep': ['newtool/deep/test_newtool.py']})

    def test_a_suite_runs_its_folder_or_its_files(self):
        commands = {suite.name: suite.command for suite in suites.suites(
            ['tools/nextwave/test_nextwave.py', 'site/page.test.js', 'showcase/compare/browser.test.js'])}
        self.assertEqual(commands, {'tools-nextwave': ['python3', '-m', 'unittest', 'discover', 'tools/nextwave'],
                                    'node-units': ['node', '--test', 'site/page.test.js'],
                                    'browser': ['node', '--test', 'showcase/compare/browser.test.js']})

    def test_implementations_and_their_captured_copies_are_left_out(self):
        self.assertEqual(members(['rust/tests/test_x.py', 'java/a.test.js', 'ada/b.browser.test.js',
                                  'reference/airlock/test_y.py', 'site/runs/src/rust/test_z.py']), {})


class OrphanGuardTest(unittest.TestCase):
    def test_a_test_file_matching_no_rule_is_named(self):
        self.assertEqual(suites.orphans(['site/page.test.js', 'tools/x/x_test.py', 'showcase/y/y.test.mjs',
                                         'site/helper.js', 'site/latest.js', 'tools/x/contest.py',
                                         'rust/z_test.py', 'tools/x/testing.py']),
                         ['showcase/y/y.test.mjs', 'tools/x/testing.py', 'tools/x/x_test.py'])

    def test_a_suite_kind_that_runs_nothing_fails(self):
        with redirect_stderr(StringIO()) as err:
            self.assertEqual(suites.main(['--run', 'nodes']), 1)
        self.assertIn('no nodes suite', err.getvalue())

    def test_every_test_file_of_the_repository_is_in_exactly_one_suite(self):
        self.assertEqual(suites.orphans(suites.repository_files()), [])


if __name__ == '__main__':
    unittest.main()
