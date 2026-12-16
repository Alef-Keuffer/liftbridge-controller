# Process timeline generated from checked records

- **Who:** Alef Keuffer, test driver (Ada/SPARK owner, showcase per ADR-0015)
- **Tools:** T3 Code (Claude Code, Opus 5.5), `~/.claude/skills/implement`, `~/.claude/skills/tdd`, `~/.claude/skills/code-review` and `~/.claude/skills/pr` (user-level skills)
- **Goal:** Issue #308: a cited weekly Process timeline (grader experience Q5, Q13, Q29, Q30, Q39, Q45; ADR-0016).
- **Context given:** AGENTS.md, ADR-0015, ADR-0016, the grader experience grilling record, AGENT_LOG.md, agent-log/, RETROSPECTIVE.md, overview/ and pages/.
- **Prompt (summary):** Implement #308 as test driver, then open the pull request.
- **Outcome:** accepted. New Process page (process/index.html) with team, practices, timeline, decisions, corrections and retrospective destinations; the last five point to the original records until their own tickets fill them. process/timeline.json holds the records. pages/timeline.py checks them at the process revision: fields, dates, students, lanes, ids, single-line excerpts, chronology against dated entries, grilling records and AGENT_LOG.md rows, and counts of log entries. It then renders one section per week, with a column per lane. The concurrent Rust skeleton shows beside the pre-freeze work. pages/offline.py fills the page from the records at the process revision, and Overview's evidence markup moved to the shared helper. The header's Process link now opens the page. Tests: pages/test_timeline.py, an offline build test in pages/test_build.py, and a Chrome check in pages/browser.test.js. No spec ids changed and nothing was copied from the airlock. SPEC.md, TEST.md, scenarios/ and model/ are unchanged.
- **Where it was wrong:** the agent's change to `test_documentation_only_rebuild_changes_process_evidence_only` expected the changed pages in one fixed order.
- **Caught by:** CI on PR #359. On Linux, `rglob` listed `process/` before `overview/`.
- **Harness fix:** the test now sorts the changed files.
