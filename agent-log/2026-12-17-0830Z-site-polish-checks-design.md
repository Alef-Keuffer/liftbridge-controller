# Site polish checks design

- **Who:** Alef Keuffer, test driver (Ada/SPARK owner's showcase, ADR-0015)
- **Tools:** Claude Code with Claude Opus 5.5 in T3 Code; skills `grill-with-docs`, `grilling` and `domain-modeling` (user skills), `pr` (user skill); one read-only general-purpose subagent for the audit
- **Goal:** Find how many polish defects the deployed site has and agree how to catch them without browsing by hand.
- **Context given:** two defects Alef saw (raw Markdown behind "Read the review findings", table headers lost after a jump to a row); the grader experience record (Q47, Q47b, Q49); ADR-0015; `showcase/build/excerpt.py`, `offline.py`, `harness.js`, `showcase/overview/inspector.js`.
- **Prompt (summary):** `/grill-with-docs` on the two defects: how many more are there, and what would catch them all?
- **Outcome:** accepted. [Grilling record](../docs/grilling/2026-12-17-site-polish-checks.md), Q1–Q12: a deterministic page lint on the built Pages artifact in CI (3 viewports on pull requests, the full Q47b set nightly on `main`), a `site-review` skill for screenshot review, each rule landing with its fixes, and ten tickets. A read-only audit of the live site found 19 defects (4 block reading), recorded with the check that would catch each. No code changed and nothing was copied from the airlock.
- **Where it was wrong:** Q2 first proposed an in-house Markdown renderer, assuming the site had none; `marked` and `mermaid` are already vendored (ADR-0015), and the raw text came from the Overview evidence control.
- **Caught by:** Alef's "if that's really the case" on Q2, then a reread of `showcase/build/vendor/` and `excerpt.py`.
- **Harness fix:** none.
