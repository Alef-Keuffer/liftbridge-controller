# Stub pages, final report links, and the own-folder and readiness rules

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code, Claude Opus 5.5; skills `implement` and `code-review` (user skills in `~/.claude/skills/`, no plugin namespace)
- **Goal:** #367, P4 of the parallel tickets record: a stub for every remaining Showcase page, the final nav and footer links, and the own-folder and readiness rules
- **Context given:** issue #367; Q7, Q10, Q11, Q15 and Q19 of `docs/grilling/2026-12-16-parallel-tickets.md`
- **Prompt (summary):** `/implement #367`; the role, test driver, came from the ticket.
- **Outcome:** accepted. Eleven stubs (`simulation/s3-race/`, `simulation/s5-wait/`, `verification/index.html`, `process/{metrics,people,retrospectives,corrections,give-up,verified}/`, `about/`, `demonstration/` under `showcase/`) load `report.js`, say "Planned in #NNN" and, in new folders, have a README. `report.js` builds every nav and footer link from its own URL, so pages two folders deep resolve them, and points Verification, Process, Demonstration, Model checking and Traceability at their final paths. The test server in `showcase/build/harness.js` now serves a folder's `index.html`. A new test in `showcase/overview/browser.test.js` builds the offline report and fetches every local link on Overview and each stub. AGENTS.md, *Architecture*, gains the own-folder rule; `docs/agents/triage-labels.md` gains the readiness paragraph. Overview's in-page "↓" links still point at its own report items; #319 rewrites Overview. Nothing copied from the airlock.
- **Where it was wrong:** the first link test also checked each stub's ticket number, so every page ticket would have had to edit the shared test, against the own-folder rule this ticket adds.
- **Caught by:** the `code-review` pass.
- **Harness fix:** none; fixed in the same PR.
