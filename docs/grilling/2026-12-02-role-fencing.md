# Grilling record: role fencing as subagents

Held on 2026-12-02 with `$grill-with-docs` in T3 Code (Antigravity), after reviewing PR #41 (`Run the roles as fenced subagents (#39)`). The session's decisions are recorded as a rejected alternative in [ADR-0007](../adr/0007-three-implementations-one-owner-each.md).

**The problem.** PR #41 tried to enforce role separation by running a parent Claude Code session that spawns `oracles`, `controller`, and `test-driver` subagents, policed by a `PreToolUse` hook (`.claude/hooks/role_fence.py`). In practice, the setup was brittle and misaligned with how the team works:
- Hard isolation is not possible in a shared repo where `controller` and `test-driver` compile and run the same code (compiler output, test output, shared files, and issue comments all leak).
- Introducing a parent orchestrator that sits between roles creates a self-inflicted leakage problem requiring prompt-length checks, `SendMessage` locks, and session markers.
- A `.claude/` hook only runs in Claude Code, whereas the team uses multiple tools (Claude Code, T3 Code, Copilot), and it blocked normal sessions outside `run-roles`.
- Guessing ownership across Rust, Java, and Ada from `*controller*` / `*hardware*` / `tests/` substrings misclassified non-`tests/` test-driver files as `shared`.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Role separation is a lightweight accidental-mistake guardrail backed by separate sessions and PR review, not a hard security boundary. | |
| Q2 | Drop the parent-with-subagents (`run-roles`) workflow; run each ticket in its own separate session or thread. | Removes all parent-policing machinery. |
| Q3 | Drop the Claude Code `.claude/` hook completely; keep all role rules tool-agnostic across Claude Code, T3 Code, and Copilot. | |
| Q4 | Close PR #41 unmerged and close Issue #39 as not planned, with an explanation comment. | |
| Q5 | Keep the tool-agnostic `Role: **oracles**.` / `Role: **controller**.` / `Role: **test driver**.` convention in `docs/agents/issue-tracker.md`, without any `run-roles` or ADR-0008 reference. | Matches `AGENTS.md` ("Each bridge ticket names its role"). |
| Q6 | Let each implementation's `<lang>/AGENTS.md` define its own controller / test-driver / shared file boundaries instead of a cross-language filename heuristic. | Matches `AGENTS.md`. |
| Q7 | Record this grilling session in `docs/grilling/` and add a one-sentence rejected-alternative note to ADR-0007; do not create a separate ADR-0008. | [ADR-0007](../adr/0007-three-implementations-one-owner-each.md) |
