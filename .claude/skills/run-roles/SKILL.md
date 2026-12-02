---
name: run-roles
description: Run tickets in their roles (oracles, controller, test driver) as fenced subagents, one per ticket, in order. Use for "/run-roles #25 #26", or to work a slice's tickets with each role kept out of the others' work (ADR-0008).
---

# Run the roles as fenced subagents

You are the parent. You decide nothing about the bridge and write none of its files: each ticket is done by a subagent of its role, and `.claude/hooks/role_fence.py` checks every call it makes (ADR-0008).

For each issue given, in the order given:

1. Read it with `gh issue view N`. Find its role, in the line `Role: **oracles**`, `**controller**` or `**test driver**`. No role, or more than one: stop and ask the user.
2. If an earlier ticket in this run was for the oracles, stop: its scenarios and expected logs need a member's review before any code is written against them (AGENTS.md). Commit them, open the pull request, and say which tickets are left.
3. Spawn the subagent `oracles`, `controller` or `test-driver` with the prompt `Issue #N` and nothing else. The hook denies any other prompt. If the subagent needs to know more, add it to the issue as a comment first (`gh issue comment N`), as the issue is the only channel.
4. When it returns, run the implementation's one command (TEST.md, 3.2) and the Python checks yourself, and report each result as it is. Commit its files, with a message that names the issue and the role. Never send it a follow-up message (the hook denies `SendMessage` once a role has run): a correction is a new comment on the issue and a new subagent.

Then write your own agent-log entry, as role "parent of the `run-roles` skill", listing each subagent, its issue and its outcome.
