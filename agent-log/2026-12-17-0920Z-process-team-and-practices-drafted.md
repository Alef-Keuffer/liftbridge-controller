# Process Team and Practices drafted from the repository's evidence

- **Who:** Alef Keuffer, test driver (Ada/SPARK owner's showcase, ADR-0015)
- **Tools:** Claude Code with Claude Opus 5.5 in T3 Code, launched by `/run-waves`; skills `implement`, `tdd`, `code-review` and `pr` (user skills)
- **Goal:** #467: replace the one-line Team and Practices stubs of the Process page (defect 17 of the site polish checks record) with content drafted from the repository, every claim cited.
- **Context given:** the issue, `.claude/skills/run-waves/ticket-thread.md`, ADR-0007, ADR-0008, ADR-0012, ADR-0014, AGENTS.md, `agent-log/README.md`, AGENT_LOG.md, RETROSPECTIVE.md, the grader experience (Q29, Q29a), parallel tickets, wave launcher and run-waves records, `docs/agents/stacked-prs.md`, and the People page's `claims.json`.
- **Prompt (summary):** `/implement #467 as test driver, then /pr`, following the run-waves ticket thread.
- **Outcome:** accepted pending Alef's review of the text (Q11a). `showcase/process/index.html`: Team gives the owner table (ada/, java/, rust/), the oracle and owner roles, the shared tooling and a link to the People page; Practices lists eleven practices (specification first, grilling, oracle sessions, one role per session, test first, one checker, agent log, review, stacked pull requests, waves, finishsession), each linked to its evidence. Following Q29a, Team does not claim a rotation between students. `test_sections.py` checks that every paragraph, list item and table row of both sections links to a file that exists in the repository, that Team names each owner and folder, and that Practices covers the ticket's practices. Nothing was copied from the airlock.
- **Where it was wrong:** the first table took the class `owners`, which the People page also loads from `process.css` for its own grid, so its owners stopped standing side by side.
- **Caught by:** `showcase/process/people/browser.test.js` in `./check`; the table is now styled as `#team table`.
- **Harness fix:** none.
