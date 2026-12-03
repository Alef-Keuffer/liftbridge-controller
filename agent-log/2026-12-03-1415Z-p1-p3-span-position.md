# P1 and P3 reworded in terms of the span's position

- **Who:** Alef Keuffer; oracles
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:implement`, `mattpocock-skills:code-review`
- **Goal:** make SPEC.md's P1 and P3 say what the shared safety checker checks, issue #65
- **Context given:** issue #65, PR #66 (issue #47), SPEC.md, GLOSSARY.md; stacked on PR #66
- **Prompt (summary):** `/implement #65 as oracles`, stacked on top of PR #66.
- **Outcome:** accepted. SPEC.md, section 2.2, now defines the span's position (down at rest, then rising, raised, lowering or down after each span message, whatever the position before it). P1 holds whenever the position is not down; P3 needs every `Out(River, Signal(Green))` while the position is raised, and an `Out(River, Signal(Red))` before the next span message. The three out-of-order logs of #65 are violations under the new wording. GLOSSARY.md gains **Span position**. No expected log changed. No implementation folder or checker code was opened; the checker's tests (32) and Ruff 0.8.6 pass on the branch. The branch was put on a stack with `gh stack init`, as `docs/agents/stacked-prs.md` says.
