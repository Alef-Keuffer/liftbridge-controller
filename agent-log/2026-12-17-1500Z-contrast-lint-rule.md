# Contrast lint rule: every text element meets WCAG AA in both themes

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Claude Opus 5.5) launched by `/run-waves`; skills `implement` (user skill), `mattpocock-skills:pr`
- **Goal:** #473, a site lint rule for text contrast, and the fix of the Specification's dark Mermaid edge labels (defect 16)
- **Context given:** issue #473 and its comment from the dropped first attempt; `.claude/skills/run-waves/ticket-thread.md`; `showcase/build/lint/` (lint runner and the console rule)
- **Prompt (summary):** implement #473 as test driver, then open the pull request.
- **Outcome:** `showcase/build/lint/rules/contrast.js`, a rule run in the page: for each element with visible text, the text colour (SVG `fill` or CSS `color`, with opacity) is composited over the layers behind it (the element's own background, its ancestors' backgrounds, and in SVG the earlier sibling shapes under the text's centre) and must reach 4.5:1, or 3:1 for large text. Inactive (`aria-disabled`, `:disabled`) and hidden text, an SVG group under `display: none` included, is skipped. Its fixture `showcase/build/lint/fixtures/contrast/` and test `contrast.browser.test.js` fail on light, dark and SVG sibling-box defects. The offline build passes it at the pull-request viewports in both themes. No page change was needed: a screenshot of a dark Specification edge label shows `#ccc` on the label's own opaque `#333`, about 7.9:1; the 4.43:1 of defect 16 came from ignoring that background. The player's and home page's labels were fixed by #486.
- **Where it was wrong:** the first draft skipped the text element's own background, so every button with light text on its own dark fill was reported at 1:1.
- **Caught by:** running the rule over the offline build.
- **Harness fix:** the fixture has a link with light text on its own dark background.
