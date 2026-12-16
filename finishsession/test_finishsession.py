"""Tests for finishsession's decisions on a branch's PR (no git or gh calls)."""

import argparse
import json
import os
import subprocess
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from unittest import mock

import finishsession
from finishsession import (
    Stop,
    check_after_push,
    check_finished_pr,
    choose_pr,
    hook_reply,
    is_agent_log_only,
    reviewers,
)


PR_URL = "https://github.com/o/r/pull/7"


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


class AgentLogOnly(unittest.TestCase):
    def test_empty(self):
        self.assertFalse(is_agent_log_only([]))

    def test_single_entry(self):
        self.assertTrue(is_agent_log_only(["agent-log/2026-12-07-0800Z-example.md"]))

    def test_multiple_entries(self):
        self.assertTrue(
            is_agent_log_only(
                [
                    "agent-log/2026-12-07-0800Z-first.md",
                    "agent-log/2026-12-07-0810Z-second.md",
                ]
            )
        )

    def test_readme_excluded(self):
        self.assertFalse(is_agent_log_only(["agent-log/README.md"]))
        self.assertFalse(
            is_agent_log_only(
                ["agent-log/2026-12-07-0800Z-example.md", "agent-log/README.md"]
            )
        )

    def test_root_agent_log_excluded(self):
        self.assertFalse(is_agent_log_only(["AGENT_LOG.md"]))

    def test_mixed_with_other_file(self):
        self.assertFalse(
            is_agent_log_only(["agent-log/2026-12-07-0800Z-example.md", "SPEC.md"])
        )


class AutoMergeAgentLog(unittest.TestCase):
    """Runs finish() against a real local bare origin in a scratch directory, with gh faked."""

    def setUp(self):
        self.old = os.getcwd()
        self.tmp = tempfile.TemporaryDirectory()
        self.remote = os.path.join(self.tmp.name, "origin.git")
        self.work = os.path.join(self.tmp.name, "work")
        self.other = os.path.join(self.tmp.name, "other")
        self.git("init", "-q", "--bare", "-b", "main", self.remote)
        self.git("clone", "-q", self.remote, self.work)
        self.configure(self.work)
        os.chdir(self.work)
        self.commit(self.work, "README.md", "hello\n")
        self.git("push", "-q", "-u", "origin", "main")
        self.git("clone", "-q", self.remote, self.other)
        self.configure(self.other)

    def tearDown(self):
        os.chdir(self.old)
        self.tmp.cleanup()

    def git(self, *args, cwd=None):
        return subprocess.run(
            ("git",) + args, check=True, capture_output=True, text=True, cwd=cwd
        ).stdout.strip()

    def configure(self, repo):
        self.git("config", "user.email", "t@t", cwd=repo)
        self.git("config", "user.name", "t", cwd=repo)

    def commit(self, repo, relpath, text):
        full = os.path.join(repo, relpath)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w") as f:
            f.write(text)
        self.git("add", relpath, cwd=repo)
        self.git("commit", "-q", "-m", relpath, cwd=repo)

    merge_fails = False

    def fake_gh(self, real_run):
        """git runs for real; gh answers as GitHub would and records each call."""
        self.gh_calls = []

        def run(*args, check=True):
            if args[0] != "gh":
                return real_run(*args, check=check)
            self.gh_calls.append(args)
            if args[1:3] == ("pr", "create"):
                return subprocess.CompletedProcess(args, 0, PR_URL + "\n", "")
            if self.merge_fails:
                return subprocess.CompletedProcess(args, 1, "", "Auto merge is not allowed for this repository")
            return subprocess.CompletedProcess(args, 0, "", "")

        return run

    def finish(self, base=None):
        args = argparse.Namespace(base=base, title=None, body_file=None, hook=False)
        with mock.patch.object(finishsession, "prs_for", return_value=[]), \
                mock.patch.object(finishsession, "run", self.fake_gh(finishsession.run)):
            with redirect_stdout(StringIO()) as stdout, redirect_stderr(StringIO()) as stderr:
                finishsession.finish(args)
        self.assertEqual(stderr.getvalue(), "")
        return stdout.getvalue()

    def test_agent_log_only_opens_a_pr_that_merges_itself(self):
        self.git("checkout", "-q", "-b", "chore/log-only")
        self.commit(self.work, "agent-log/2026-12-07-0800Z-example.md", "# Example\n")
        self.commit(self.other, "other.txt", "concurrent\n")
        self.git("push", "-q", "origin", "main", cwd=self.other)
        main_before = self.git("rev-parse", "refs/heads/main", cwd=self.remote)

        output = self.finish()

        head = self.git("rev-parse", "HEAD")
        self.assertEqual(self.git("rev-parse", "refs/heads/chore/log-only", cwd=self.remote), head)
        self.assertEqual(self.git("rev-parse", "refs/heads/main", cwd=self.remote), main_before)
        self.assertTrue(finishsession.is_ancestor(main_before, head))
        create, merge = self.gh_calls
        self.assertEqual(create[1:3], ("pr", "create"))
        self.assertNotIn("--reviewer", create)
        self.assertEqual(merge, ("gh", "pr", "merge", PR_URL, "--auto", "--merge"))
        self.assertIn(PR_URL, output)

    def test_auto_merge_refused_stops(self):
        self.git("checkout", "-q", "-b", "chore/no-auto")
        self.commit(self.work, "agent-log/2026-12-07-0800Z-example.md", "# Example\n")
        self.merge_fails = True

        with self.assertRaisesRegex(Stop, "Auto merge is not allowed"):
            self.finish()

    def test_non_agent_log_still_requires_pr(self):
        self.git("checkout", "-q", "-b", "feat/mixed")
        self.commit(self.work, "agent-log/2026-12-07-0800Z-example.md", "# Example\n")
        self.commit(self.work, "notes.txt", "not a log\n")
        before = self.git("rev-parse", "refs/heads/main", cwd=self.remote)

        with self.assertRaisesRegex(Stop, "has no PR"):
            self.finish()

        self.assertEqual(self.git("rev-parse", "refs/heads/main", cwd=self.remote), before)

    def test_agent_log_readme_still_requires_pr(self):
        self.git("checkout", "-q", "-b", "docs/log-readme")
        self.commit(self.work, "agent-log/README.md", "# Template\n")
        before = self.git("rev-parse", "refs/heads/main", cwd=self.remote)

        with self.assertRaisesRegex(Stop, "has no PR"):
            self.finish()

        self.assertEqual(self.git("rev-parse", "refs/heads/main", cwd=self.remote), before)

    def test_agent_log_on_stack_does_not_auto_merge(self):
        self.git("checkout", "-q", "-b", "feat/base")
        self.commit(self.work, "base.txt", "base\n")
        self.git("push", "-q", "-u", "origin", "feat/base")
        self.git("checkout", "-q", "-b", "chore/stacked-log")
        self.commit(self.work, "agent-log/2026-12-07-0800Z-stacked.md", "# Stacked\n")
        before = self.git("rev-parse", "refs/heads/main", cwd=self.remote)

        with self.assertRaisesRegex(Stop, "has no PR"):
            self.finish(base="feat/base")

        self.assertEqual(self.git("rev-parse", "refs/heads/main", cwd=self.remote), before)

if __name__ == "__main__":
    unittest.main()
