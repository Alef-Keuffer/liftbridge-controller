# Code the comment sweep flagged MUST KILL reshaped in site/ and pages/

- **Who:** Alef Keuffer; no bridge role (the Showcase site)
- **Tools:** T3 Code, Claude Code, Opus 5.5; `implement`, `pr` and `code-review` (user skills in `~/.claude/skills`); four `general-purpose` subagents (Claude Code built-in), one per disjoint file group, then one Standards and one Spec reviewer
- **Goal:** #339, the third layer of the comment standard stack
- **Context given:** issue #339 and its `MUST KILL` table from the sweep (#338), the **Comments** subsection of `AGENTS.md`
- **Prompt (summary):** `/implement #339`, then push and open the pull request
- **Outcome:** 35 of the table's 46 rows are reshaped by a rename, an extraction or a named value, and their comments are gone. Eleven are kept or done another way, each with its reason [replied on #339](https://github.com/Alef-Keuffer/liftbridge-controller/issues/339). Nothing was copied from the airlock. ruff 0.8.6, `unittest discover site` (85) and `pages` (13), `node --test 'site/*.test.js'` (151, comment check included) and `pages/browser.test.js` (29, 1 skipped) all pass. Test files changed only where the table asks for a rename, plus `serve.HOST` in `pages/browser.test.js`, which the `LOOPBACK_ONLY_HOST` rename forces, and the line numbers in `site/test_capture.py`, now computed from the fixture. The values asserted are unchanged.
- **Where it was wrong:** one subagent wrote the 1775px breakpoint as `calc(1100px / 0.62)`, which is 1774.19px. It also moved the drawer's bottom offset into `site.css` with a 0px fallback, where the player's was 56px. Another first named the Ada fixture's parts but left the Java and Rust line numbers bare.
- **Caught by:** the `code-review` Standards and Spec passes
- **Harness fix:** none; the 1775px literal is restored, the player now sets `--bar-h: 56px` itself, and the fixture lines are computed with `line_of`
