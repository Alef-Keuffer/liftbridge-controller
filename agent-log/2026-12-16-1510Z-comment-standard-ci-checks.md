# The Comments rule in AGENTS.md, checked in CI

- **Who:** Alef Keuffer; no bridge role (repo conventions and the Showcase site)
- **Tools:** T3 Code, Claude Code, Opus 5.5; `implement` (user skill in `~/.claude/skills`), `code-review` (user skill in `~/.claude/skills`)
- **Goal:** #337, the first layer of the comment standard stack
- **Context given:** issue #337, the [comment standard grilling record](../docs/grilling/2026-12-16-comment-standard.md) (Q1, Q5, Q6, Q8, Q10), `AGENTS.md`, `ruff.toml`, `.github/workflows/ci.yml`, `site/scroll.test.js` as the house pattern
- **Prompt (summary):** `/implement #337`
- **Outcome:** `AGENTS.md` gains the Q10 **Comments** subsection word for word. `ruff.toml` enables `ERA001`, `FIX001`–`FIX004` and `PGH004`. The new `site/comments.test.js` runs under the existing `node --test 'site/*.test.js'` CI step and fails on TODO/FIXME/XXX/HACK and on comment lines ending in `;`, `{` or `}` in `site/*.js`. Ruff flagged nothing in `site/` or `pages/`. The JS check flagged 17 lines: 13 prose lines ending in `;` were reflowed with their wording unchanged, and the usage examples in `site/source.js` and `site/controller-panel.js` lost their statement semicolons and the `create({ … })` wrapper. Every existing test passes unchanged.
- **Where it was wrong:** ERA001 reads the `# Implements:` and `# Verifies:` tags in `safetycheck/` and `scenariocheck/` as annotated code (17 hits). Those folders are outside the ticket's scope, so `ruff.toml` exempts them from ERA001 instead of adding `noqa` lines there. The first check missed a TODO after code on the same line, and its helper carried a comment the new rule forbids.
- **Caught by:** the ERA001 hits by the first ruff run; the other two by the `code-review` Spec and Standards passes
