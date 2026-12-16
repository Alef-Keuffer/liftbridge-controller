# Grilling record: the comment check over every Showcase page folder

Held on 2026-12-16 by Alef Keuffer with `/grill-with-docs` in T3 Code (Claude Code, Opus 5.5), to review #382 before implementation. Cite its questions as "page comment check, Q1". The comment rules are in AGENTS.md, *Comments*, and the [comment standard record](2026-12-16-comment-standard.md); the page layout is in the [parallel tickets record](2026-12-16-parallel-tickets.md).

**The problem.** `site/comments.test.js` checks `site/*.js`, `pages/*.js` and, since #364 (PR #381, merged), each page's `browser.test.js` from a hand-kept list of seven folders. The other `*.js` files in those folders are unchecked. Run over every `*.js` file there, the current `offences()` flags exactly the two lines #382 names, `simulation/simulation.js:3` and `traceability/trace-core.js:21`, and nothing else. `./check` and `ci.yml` already run `node --test 'site/*.test.js'`, so the wider test needs no wiring.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | The test finds the page folders instead of listing them: every top-level folder holding a `browser.test.js`, the same rule `./check` uses with `'*/browser.test.js'`. It asserts that the seven current pages (`overview`, `simulation`, `traceability`, `compare`, `verification`, `specification`, `process`) are among those found, so a broken discovery cannot pass on an empty set. #382's criterion "the list of those folders is kept in one place" becomes "no hand-kept list of page folders". | A list, even in one place, must still be edited for a new page, which is what #382 set out to avoid. |
| Q2 | `CODE_LIKE` (`/[;{}]$/`) stays as it is. The two comments are rewrapped, wording unchanged, so that no line ends in `;`. | Rejected: loosening the regex for prose ending in `word;`, which weakens a check CI relies on. |
| Q3 | #382 keeps the role **test driver**, as #364 did. | Shared site tooling has no role of its own under ADR-0007; not worth an ADR. |

No glossary term and no ADR: the change is cheap to reverse and this record explains it.

## Handoff

Update #382's acceptance criteria with Q1, then implement it in a fresh session: `/implement #382 as test driver`.
