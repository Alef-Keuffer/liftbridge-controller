"""Tests for finishsession's decisions on a branch's PR (no git or gh calls)."""

import json
import os
import subprocess
import tempfile
import unittest

import finishsession
from finishsession import Stop, check_after_push, check_finished_pr, choose_pr, hook_reply, reviewers


def pr(number, state, head="a" * 40):
    return {"number": number, "state": state, "baseRefName": "main", "headRefOid": head, "url": ""}


class ChoosePr(unittest.TestCase):
    def test_none(self):
        self.assertIsNone(choose_pr([]))

    def test_open_wins_over_newer_merged(self):
        self.assertEqual(choose_pr([pr(103, "MERGED"), pr(90, "OPEN")])["number"], 90)

    def test_most_recent_finished(self):
        self.assertEqual(choose_pr([pr(41, "CLOSED"), pr(103, "MERGED")])["number"], 103)


class FinishedPr(unittest.TestCase):
    def test_merged_with_everything_on_base(self):
        self.assertTrue(check_finished_pr(pr(103, "MERGED"), True, "b"))

    def test_merged_with_commits_left(self):
        # The #103 case: the PR merged, then one more commit was pushed.
        with self.assertRaisesRegex(Stop, "cherry-pick"):
            check_finished_pr(pr(103, "MERGED"), False, "b")

    def test_closed(self):
        with self.assertRaisesRegex(Stop, "closed"):
            check_finished_pr(pr(41, "CLOSED"), False, "b")


class AfterPush(unittest.TestCase):
    def test_open_at_head(self):
        check_after_push(pr(104, "OPEN"), "a" * 40)

    def test_merged_during_push(self):
        with self.assertRaisesRegex(Stop, "merged"):
            check_after_push(pr(103, "MERGED"), "a" * 40)

    def test_behind_head(self):
        with self.assertRaisesRegex(Stop, "not at HEAD"):
            check_after_push(pr(104, "OPEN", head="b" * 40), "a" * 40)


class Reviewers(unittest.TestCase):
    def test_everyone_but_me(self):
        self.assertEqual(reviewers("alef-keuffer"), ["diogo-febra-ferreira", "artmear"])


class HookReply(unittest.TestCase):
    def test_nothing_unsaved(self):
        self.assertEqual(hook_reply("{}", [], []), "")

    def test_pending_only_warns(self):
        reply = json.loads(hook_reply("{}", [], ["b has no pull request."]))
        self.assertNotIn("decision", reply)
        self.assertIn("b has no pull request.", reply["systemMessage"])

    def test_lost_blocks_once(self):
        reply = json.loads(hook_reply('{"stop_hook_active": false}', ["PR #103 is already merged"], []))
        self.assertEqual(reply["decision"], "block")
        self.assertIn("PR #103", reply["reason"])

    def test_lost_then_lets_the_next_stop_pass(self):
        reply = json.loads(hook_reply('{"stop_hook_active": true}', ["PR #103 is already merged"], []))
        self.assertNotIn("decision", reply)


class InBase(unittest.TestCase):
    """Runs git in a scratch repo, where refs/remotes/origin/main stands for the remote."""

    def setUp(self):
        self.old = os.getcwd()
        self.tmp = tempfile.TemporaryDirectory()
        os.chdir(self.tmp.name)
        for args in (["init", "-q", "-b", "main"], ["config", "user.email", "t@t"], ["config", "user.name", "t"]):
            self.git(*args)
        self.commit("a.txt", "a")
        self.git("checkout", "-q", "-b", "work")
        self.commit("b.txt", "b")
        self.commit("c.txt", "c")

    def tearDown(self):
        os.chdir(self.old)
        self.tmp.cleanup()

    def git(self, *args):
        subprocess.run(("git",) + args, check=True, capture_output=True)

    def commit(self, name, text):
        with open(name, "w") as f:
            f.write(text)
        self.git("add", name)
        self.git("commit", "-q", "-m", name)

    def squash_onto_main(self, *names):
        self.git("checkout", "-q", "main")
        self.git("checkout", "work", "--", *names)
        self.git("commit", "-q", "-m", "squash")
        self.git("update-ref", "refs/remotes/origin/main", "main")
        self.git("checkout", "-q", "work")

    def test_squash_merged(self):
        self.squash_onto_main("b.txt", "c.txt")
        self.assertTrue(finishsession.in_base("main"))

    def test_partly_squashed(self):
        self.squash_onto_main("b.txt")
        self.assertFalse(finishsession.in_base("main"))


if __name__ == "__main__":
    unittest.main()
