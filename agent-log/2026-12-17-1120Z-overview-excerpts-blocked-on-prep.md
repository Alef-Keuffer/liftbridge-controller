# Overview evidence excerpts blocked on a preparation ticket

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code (Claude Code), Opus 5.5; `implement` (user skill), `.claude/skills/run-waves/ticket-thread.md` (repository skill, launched by `/run-waves`)
- **Goal:** #470, the Overview evidence excerpts rendering their Markdown, with the markdown and content-type page lint rules
- **Context given:** #470, #463, `docs/grilling/2026-12-17-site-polish-checks.md` (Q2a, Q4, Q7, Q11a), `showcase/build/lint/`, `showcase/build/excerpt.py`, `showcase/build/offline.py`
- **Prompt (summary):** implement #470 as test driver, then open its pull request, following the ticket-thread rules of `/run-waves`.
- **Outcome:** blocked. A probe of draft markdown and content-type rules on the offline build at `585282c` found violations outside the ticket's folders: the footer of the shared `showcase/overview/report.js` links the captured `SPEC.md` and `TEST.md` raw on every page; every Process page's evidence controls show escaped Markdown; S3 race links its expected log raw and Metrics its `metrics.json`. Filed #484 (`Prep:`), which fixes those, and set #470 as blocked by it. The draft rules were dropped; a fresh thread redoes #470 once #484 merges.
