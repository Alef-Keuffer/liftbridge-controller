"""Tests for finishsession's decisions on a branch's PR (no git or gh calls)."""

import unittest

import json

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
        self.assertEqual(hook_reply("{}", []), "")

    def test_blocks_once_with_the_issues(self):
        reply = json.loads(hook_reply('{"stop_hook_active": false}', ["b has no pull request."]))
        self.assertEqual(reply["decision"], "block")
        self.assertIn("b has no pull request.", reply["reason"])

    def test_lets_the_next_stop_pass(self):
        self.assertEqual(hook_reply('{"stop_hook_active": true}', ["x"]), "")

    def test_unreadable_input_still_blocks(self):
        self.assertIn("block", hook_reply("not json", ["x"]))


if __name__ == "__main__":
    unittest.main()
