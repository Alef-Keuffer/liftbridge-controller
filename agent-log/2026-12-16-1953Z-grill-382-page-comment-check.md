# #382 reviewed: the comment check finds page folders instead of listing them

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code (Claude Code, Opus 5.5); skills `grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling` (user skills)
- **Goal:** check whether #382 (guard every Showcase page folder's `*.js` comments) makes sense
- **Context given:** #382, `site/comments.test.js`, `./check`, `ci.yml`, AGENTS.md *Comments*
- **Prompt (summary):** `/grill-with-docs Does #382 make sense?`
- **Outcome:** accepted. #382 holds: run over every page folder's `*.js`, the current check flags exactly the two comments it names. Three decisions in [the grilling record](../docs/grilling/2026-12-16-page-comment-check.md): discover page folders by `browser.test.js` instead of a hand-kept list, keep `CODE_LIKE` and rewrap the comments, keep the test driver role. #382's first criterion and its blocker section were updated to match. No code changed.
