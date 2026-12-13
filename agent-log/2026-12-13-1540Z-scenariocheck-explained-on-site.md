# scenariocheck explained on the site

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5); skills `implement` and `code-review` (user skills in `~/.claude/skills`), `superpowers:using-superpowers`
- **Goal:** #285, explain scenariocheck in the landing page's Tests stop and name it in the Working solution fact
- **Context given:** issue #285 and the grilling record `docs/grilling/2026-12-13-scenariocheck-on-the-site.md` (Q1 to Q4)
- **Prompt (summary):** `/implement #285 as test driver`.
- **Outcome:** accepted. `site/index.html`: the Tests stop gets `id="tests"`, the Q2 sentence, and evidence links to TEST.md, section 3.2, and `scenariocheck/`. In each summary row, the word `scenariocheck` links to `#tests`. `site/landing-core.js`: the Working solution fact reads "Scenarios passing scenariocheck: …", and `site/landing-core.test.js` was changed first to expect it (red, then green). The tracecheck and safetycheck columns are unchanged, and no recapture was made. `node --test 'site/*.test.js'` (147 pass), the site's Python tests, `safetycheck/` and `scenariocheck/` tests, and Ruff all pass. Nothing was copied from the airlock. The two-axis review found no spec gap. One style fix (if/else in place of a `return` from `forEach`) went in. Two findings were left as decided: the fact's label (Q3) and the "10 runs" wording (Q2). One was left as out of scope: the inline row rendering has no unit test, as before.
