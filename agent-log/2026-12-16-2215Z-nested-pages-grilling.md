# Shared Showcase tools must reach a page at any depth; Pages deploy trigger misses the sections

- **Who:** Alef Keuffer; no bridge role (a grilling session on the Showcase tooling)
- **Tools:** T3 Code, Claude Code, Opus 5.5; `grill-with-docs` (user skill), `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`
- **Goal:** find out why #409 repeats the shape of #405, and whether it will happen again
- **Context given:** issues #405 and #409, the parallel tickets and top-level folders grilling records, AGENTS.md
- **Prompt (summary):** "#409 looks very similar to #405. Will that happen again?"
- **Outcome:** accepted. [Nested pages record](../docs/grilling/2026-12-16-nested-pages.md), Q1–Q6: parallel tickets, Q7, nested pages under sections, while the shared tools walk one level deep; a third instance is merged (`site/comments.test.js` skips the s3-race and s5-wait `.js` files), and `pages.yml` has not deployed since #399 because its path filter misses `showcase/<section>/**` (since #389). Two tickets handed off: the Pages trigger, urgent, and a sweep of every shared walker with a depth-two guard each.
- **Where it was wrong:** it first left the `site/` walkers and the workflow files unread, judging them out of scope by name; it also claimed the #309 metrics page was unpublished, though #309 is still open.
- **Caught by:** the user asked why it had not checked; reading `pages.yml` then found the deploy gap, and `gh issue view 309` corrected the metrics claim.
- **Harness fix:** none; the record's Q5 widens the rule to lists of folders by name.
