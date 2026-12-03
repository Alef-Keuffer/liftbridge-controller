# Decisions for fixing the safety checker's P1 and P3

- **Who:** Alef Keuffer; oracles
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `code-review`, `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`
- **Goal:** decide how to fix the bugs that the review of PR #66 (issue #47) found, with PR #67 (issue #65) stacked on it
- **Context given:** PRs #66 and #67, issue #65, SPEC.md (P1, P3), `docs/grilling/2026-12-03-architecture-review.md`
- **Prompt (summary):** review PR #66, then `/grill-with-docs I want to fix the bugs`.
- **Outcome:** accepted. The review reported 11 findings, two of them bugs: P1 and P3 miss logs that #67's wording forbids. The grilling settled nine decisions in [the grilling record](../docs/grilling/2026-12-03-checker-bug-fixes.md): keep the stricter span position, which reverses Q1 of the architecture review (pointer added there); check P1 and P3 as invariants on the bridge after each message, one violation per breach; reword P3 as an invariant; put #67 under #66; two tickets, oracles then test driver. No ADR, no glossary change. No code was read in an implementation folder.
