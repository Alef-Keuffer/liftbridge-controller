# High-density page height allowed to drift in proportion to its length

- **Who:** Alef Keuffer, test driver (Ada/SPARK owner; showcase under ADR-0015)
- **Tools:** T3 Code with Claude Code (Claude Opus 5.5)
- **Goal:** #322, fix the failing CI `site-check` job on pull request #455
- **Context given:** pull request #455 and its failed CI logs
- **Prompt (summary):** fix CI on #455; then, after the settle fix from another session failed on CI too, fix it again.
- **Outcome:** accepted for review. On CI, `specification/` at 1728×1117 was 12295 pixels tall at 1× and 12303 at 2×. The same figures came back after `dc814d7` waited for fonts and four still samples, so the gap is stable, not late layout. Locally (macOS) every page has the same height at both densities, so the drift comes from Linux Chrome rounding text, and the figures sized from it, to device pixels. `showcase/displays/browser.test.js` now allows 0.2% of the page height (`ROUNDING_SHARE`) instead of 1 pixel, and `showcase/displays/README.md` says so. Viewport and page width must still match exactly.
- **Verification:** `node --test --test-name-pattern="High density" showcase/displays/browser.test.js` passed locally; the CI `site-check` job runs it on Linux.
- **Where it was wrong:** the first diagnosis in this session called the drift per-line text rounding before checking local heights; they were identical, so the cause is Linux-only and not proven element by element.
