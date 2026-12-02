"""Tests of the role fence (ADR-0008). Run: python -m unittest discover .claude/hooks"""

import unittest

from role_fence import decide_parent, decide_role

ROOT = "/repo"
EXISTING = {
    "/repo/rust/src/road_controller.rs",
    "/repo/rust/src/road_hardware.rs",
    "/repo/rust/tests/scenarios.rs",
    "/repo/rust/src/messages.rs",
    "/repo/SPEC.md",
}


def role(name, tool, **tool_input):
    return decide_role(name, tool, tool_input, ROOT, ROOT, EXISTING.__contains__)


class Oracles(unittest.TestCase):
    def test_reads_the_specification_and_scenarios(self):
        self.assertIsNone(role("oracles", "Read", file_path="/repo/SPEC.md"))
        self.assertIsNone(role("oracles", "Read", file_path="scenarios/s1_main.txt"))
        self.assertIsNone(role("oracles", "Read", file_path="/repo/reference/airlock/rust/src/lib.rs"))

    def test_never_reads_an_implementation(self):
        for path in ("/repo/rust/src/messages.rs", "java/pom.xml", "/repo/ada/tests/x.adb"):
            self.assertIn("implementation", role("oracles", "Read", file_path=path))

    def test_never_escapes_the_repo(self):
        self.assertIsNotNone(role("oracles", "Read", file_path="/repo/docs/../rust/src/x.rs"))
        self.assertIsNotNone(role("oracles", "Read", file_path="/elsewhere/rust/src/x.rs"))

    def test_searches_only_below_the_implementations(self):
        self.assertIsNotNone(role("oracles", "Grep", pattern="Request"))
        self.assertIsNotNone(role("oracles", "Grep", pattern="Request", path="/repo"))
        self.assertIsNone(role("oracles", "Grep", pattern="Request", path="/repo/scenarios"))
        self.assertIsNotNone(role("oracles", "Glob", pattern="../rust/**", path="/repo/docs"))
        self.assertIsNone(role("oracles", "Glob", pattern="*.txt", path="scenarios"))

    def test_writes_only_the_oracles_files(self):
        self.assertIsNone(role("oracles", "Write", file_path="/repo/scenarios/s16.expected.txt"))
        self.assertIsNone(role("oracles", "Edit", file_path="/repo/SPEC.md"))
        self.assertIsNone(role("oracles", "Write", file_path="/repo/agent-log/x.md"))
        self.assertIsNotNone(role("oracles", "Edit", file_path="/repo/AGENTS.md"))
        self.assertIsNotNone(role("oracles", "Write", file_path="/repo/.claude/hooks/role_fence.py"))
        self.assertIsNotNone(role("oracles", "Write", file_path="/repo/safetycheck/safetycheck.py"))

    def test_runs_only_gh_issue_view(self):
        self.assertIsNone(role("oracles", "Bash", command="gh issue view 25 --comments"))
        self.assertIsNotNone(role("oracles", "Bash", command="cat rust/src/messages.rs"))
        self.assertIsNotNone(role("oracles", "Bash", command="cargo test"))
        self.assertIsNotNone(role("oracles", "Bash", command="gh issue view 25; cat rust/x"))

    def test_uses_no_other_tool(self):
        self.assertIsNotNone(role("oracles", "WebFetch", url="https://github.com/x"))
        self.assertIsNotNone(role("oracles", "Agent", prompt="x"))
        self.assertIsNotNone(role("oracles", "mcp__t3-code__pull_request_read", number=1))


class Controller(unittest.TestCase):
    def test_reads_its_own_and_the_shared_files(self):
        self.assertIsNone(role("controller", "Read", file_path="/repo/rust/src/road_controller.rs"))
        self.assertIsNone(role("controller", "Read", file_path="/repo/rust/src/messages.rs"))
        self.assertIsNone(role("controller", "Read", file_path="/repo/scenarios/s1_main.expected.txt"))
        self.assertIsNone(role("controller", "Read", file_path="/repo/rust/target/scenarios/s1_main.actual.txt"))

    def test_never_reads_the_test_drivers_files(self):
        for path in (
            "/repo/rust/tests/scenarios.rs",
            "/repo/rust/src/road_hardware.rs",
            "/repo/java/src/test/java/bridge/ScenarioTest.java",
            "/repo/ada/tests/scenario_runner.adb",
            "/repo/java/src/main/java/bridge/SpanHardware.java",
        ):
            self.assertIn("test driver", role("controller", "Read", file_path=path))

    def test_never_searches_a_folder_holding_them(self):
        self.assertIsNotNone(role("controller", "Grep", pattern="x", path="/repo/rust"))
        self.assertIsNotNone(role("controller", "Grep", pattern="x", path="/repo/rust/src"))
        self.assertIsNone(role("controller", "Grep", pattern="x", path="/repo/rust/src/road_controller.rs"))
        self.assertIsNone(role("controller", "Grep", pattern="x", path="/repo/scenarios"))

    def test_may_create_but_not_change_a_test_driver_file(self):
        self.assertIsNone(role("controller", "Write", file_path="/repo/rust/src/span_hardware.rs"))
        self.assertIsNotNone(role("controller", "Write", file_path="/repo/rust/src/road_hardware.rs"))
        self.assertIsNotNone(role("controller", "Edit", file_path="/repo/rust/src/road_hardware.rs"))

    def test_writes_its_own_shared_and_log_files_only(self):
        self.assertIsNone(role("controller", "Edit", file_path="/repo/rust/src/road_controller.rs"))
        self.assertIsNone(role("controller", "Edit", file_path="/repo/rust/src/messages.rs"))
        self.assertIsNone(role("controller", "Write", file_path="/repo/agent-log/x.md"))
        self.assertIsNotNone(role("controller", "Edit", file_path="/repo/scenarios/s1_main.expected.txt"))
        self.assertIsNotNone(role("controller", "Edit", file_path="/repo/SPEC.md"))

    def test_runs_the_build_and_the_checkers(self):
        for command in (
            "cd rust && cargo test",
            "cargo clippy --all-targets -- -D warnings",
            "cd java && mvn verify",
            "cd ada && alr test",
            "python3 tracecheck/tracecheck.py --dir scenarios rust/target/scenarios",
            "python safetycheck/safetycheck.py --dir rust/target/scenarios",
            "gh issue view 26",
        ):
            self.assertIsNone(role("controller", "Bash", command=command), command)

    def test_runs_nothing_else(self):
        for command in (
            "cat rust/tests/scenarios.rs",
            "cargo test && cat rust/tests/scenarios.rs",
            "cargo test $(cat x)",
            "alr exec -- cat x",
            "python3 tracecheck/tracecheck.py --dir rust/tests rust/target",
            "git show HEAD",
        ):
            self.assertIsNotNone(role("controller", "Bash", command=command), command)


class TestDriver(unittest.TestCase):
    def test_reads_its_own_and_the_shared_files(self):
        self.assertIsNone(role("test-driver", "Read", file_path="/repo/rust/tests/scenarios.rs"))
        self.assertIsNone(role("test-driver", "Read", file_path="/repo/rust/src/road_hardware.rs"))
        self.assertIsNone(role("test-driver", "Read", file_path="/repo/rust/src/messages.rs"))

    def test_never_reads_the_controllers(self):
        for path in (
            "/repo/rust/src/road_controller.rs",
            "/repo/java/src/main/java/bridge/SpanController.java",
            "/repo/ada/src/river_controller.adb",
        ):
            self.assertIn("controller", role("test-driver", "Read", file_path=path))

    def test_may_create_an_empty_controller_once(self):
        self.assertIsNone(role("test-driver", "Write", file_path="/repo/rust/src/span_controller.rs"))
        self.assertIsNotNone(role("test-driver", "Write", file_path="/repo/rust/src/road_controller.rs"))

    def test_never_writes_the_oracles(self):
        self.assertIsNotNone(role("test-driver", "Write", file_path="/repo/scenarios/s1_main.expected.txt"))


class Bypasses(unittest.TestCase):
    """Regression tests for the bypasses the review of #39 found."""

    def test_case_does_not_matter(self):
        self.assertIsNotNone(role("oracles", "Read", file_path="/repo/Rust/src/main.rs"))
        self.assertIsNotNone(role("oracles", "Grep", pattern="x", path="RUST"))
        self.assertIsNotNone(role("controller", "Read", file_path="/repo/rust/Tests/s.rs"))
        self.assertIsNotNone(role("test-driver", "Read", file_path="/repo/java/src/main/java/b/SpanCONTROLLER.java"))

    def test_folders_count_as_well_as_file_names(self):
        self.assertIsNotNone(role("test-driver", "Read", file_path="/repo/rust/src/controllers/road.rs"))
        self.assertIsNotNone(role("controller", "Read", file_path="/repo/rust/src/hardware/span.rs"))

    def test_paths_after_an_equals_sign_are_checked(self):
        command = "python3 tracecheck/tracecheck.py --x=rust/tests/a.rs"
        self.assertIsNotNone(role("controller", "Bash", command=command))

    def test_the_one_command_runs_as_a_chain(self):
        command = "cd rust && cargo test && cargo clippy --all-targets -- -D warnings"
        self.assertIsNone(role("controller", "Bash", command=command))
        self.assertIsNotNone(role("controller", "Bash", command="cd rust && cargo test && cat tests/x.rs"))

    def test_no_skill_in_a_role(self):
        self.assertIsNotNone(role("controller", "Skill", skill="anything"))


class Parent(unittest.TestCase):
    def test_never_changes_the_fence_once_a_role_ran(self):
        for path in ("/repo/.claude/agents/oracles.md", "/repo/.claude/hooks/role_fence.py", "/repo/.claude/settings.json"):
            self.assertIsNotNone(decide_parent("Edit", {"file_path": path}, True, ROOT))
            self.assertIsNone(decide_parent("Edit", {"file_path": path}, False, ROOT))
        self.assertIsNone(decide_parent("Edit", {"file_path": "/repo/AGENTS.md"}, True, ROOT))

    def test_writes_no_role_work_itself(self):
        for path in ("/repo/rust/src/road_controller.rs", "/repo/Java/pom.xml", "/repo/scenarios/s1_main.expected.txt"):
            self.assertIn("run-roles", decide_parent("Write", {"file_path": path}, False, ROOT))
            self.assertIsNotNone(decide_parent("Edit", {"file_path": path}, False, ROOT))
        self.assertIsNone(decide_parent("Edit", {"file_path": "/repo/SPEC.md"}, False, ROOT))
        self.assertIsNone(decide_parent("Write", {"file_path": "/repo/agent-log/x.md"}, False, ROOT))

    def test_the_description_carries_nothing(self):
        spawn = {"subagent_type": "oracles", "prompt": "Issue #7", "description": "Oracles for issue #7"}
        self.assertIsNone(decide_parent("Agent", spawn, False, ROOT))
        spawn["description"] = "Oracles; note the controller uses a HashMap in road_controller.rs"
        self.assertIsNotNone(decide_parent("Agent", spawn, False, ROOT))


    def test_briefs_a_role_with_an_issue_number_only(self):
        self.assertIsNone(decide_parent("Agent", {"subagent_type": "oracles", "prompt": "Issue #7"}, False, ROOT))
        self.assertIsNone(decide_parent("Agent", {"subagent_type": "controller", "prompt": "#26"}, False, ROOT))
        self.assertIsNotNone(
            decide_parent("Agent", {"subagent_type": "oracles", "prompt": "Issue #7. The code uses x."}, False, ROOT)
        )

    def test_other_subagents_are_not_fenced(self):
        self.assertIsNone(decide_parent("Agent", {"subagent_type": "Explore", "prompt": "anything"}, False, ROOT))
        self.assertIsNone(decide_parent("Read", {"file_path": "/repo/rust/src/x.rs"}, True, ROOT))

    def test_no_message_to_a_running_role(self):
        self.assertIsNotNone(decide_parent("SendMessage", {"to": "a1", "message": "x"}, True, ROOT))
        self.assertIsNone(decide_parent("SendMessage", {"to": "a1", "message": "x"}, False, ROOT))


if __name__ == "__main__":
    unittest.main()
