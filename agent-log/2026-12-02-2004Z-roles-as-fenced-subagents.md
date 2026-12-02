# Run the roles as fenced subagents

- **Who:** Alef Keuffer, no role of the bridge: agent tooling, which reads no implementation (none exists) and writes no scenario or expected log
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`; the `claude-code-guide` subagent checked the hook and subagent features in the Claude Code docs
- **Goal:** Issue #39: a parent session runs each ticket as a subagent of its role, and deterministic checks keep each role out of the others' work.
- **Context given:** issues #12, #25 and #26, AGENTS.md, ADR-0007, TEST.md, and the Claude Code docs on subagents and hooks.
- **Prompt (summary):** after #12, the user asked for one agent that runs the three roles as subagents, with deterministic checks that they do not see each other's work.
- **Outcome:** accepted; [ADR-0008](../docs/adr/0008-roles-run-as-fenced-subagents.md). `.claude/hooks/role_fence.py`, a `PreToolUse` hook set in `.claude/settings.json`, with 28 unit tests (on CI, and passing on Python 3.8); three subagents in `.claude/agents/`; the `run-roles` skill. Checked live: the hook denied the parent's briefing of an `oracles` subagent with anything but an issue number, under `bypassPermissions`, and a subagent's calls reach the hook with their `agent_type`. AGENTS.md now names the split of an implementation's files between the controller and the test driver.
- **Copied:** nothing; the airlock has no agent tooling.
- **Where it was wrong:** the first plan fenced the controller to `src/` and the test driver to `tests/`; issue #25 has the test driver write the fake hardware, the run context and empty controllers in `src/`, so the files are split by name instead. Two bugs, caught by the tests written first: the oracles, with no "other role", were fenced from every file outside the implementations, and the checkers' paths into `target/` were refused.
- **Caught by:** rereading issue #25; the unit tests.
- **Where it was wrong, after the review:** the first version had bypasses: paths in another case (`Rust/`, macOS ignores case), controller code in a `controllers/` folder, a path after `=` in a command's arguments, symbolic links, and skills; the parent could still edit the roles' prompts or the hook after spawning a role, or write in the Agent description. It also refused the one command of TEST.md, 3.2, chained with `&&`. All are fixed, each with a regression test. Not fixable by a hook, and now stated in ADR-0008: code a role writes and runs can read any file.
- **Caught by (review):** the adversarial review sub-agent of `mattpocock-skills:code-review`, which proved each bypass against the decision functions.
- **Harness fix:** AGENTS.md states the file naming the fence relies on.
