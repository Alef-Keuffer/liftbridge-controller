# Grilling: the kept message goes first, so no expected log needs gaps for it

- **Who:** Alef Keuffer, oracles (documentation phase)
- **Tools:** T3 Code with Claude Code (Claude Opus 5.5); skills `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling` and `mattpocock-skills:domain-modeling`
- **Goal:** Find something better than the `...` gaps that PR #80 (#75) used where two controllers log at the same moment
- **Context given:** PR #80 and its agent-log entry; `SPEC.md` and `TEST.md` as changed by #74; ADR-0010; the [grilling record on the span controller's wait](../docs/grilling/2026-12-03-span-controller-wait.md); `GLOSSARY.md`
- **Prompt (summary):** `/grill-with-docs Can we do better?`, right after the session that wrote #80.
- **Outcome:** Accepted by the owner. Recorded as Q20: the river sends `Request` before `Release`, and the span controller sends `Revoke` before `Granted(Road)`; T30 is kept in `RiverHolds` too, and T31 in `Closed` too; new decision D20 states the rule. The races disappear, so S7, S8, S9 and S15 can be gapless again. ADR-0010's paragraph is edited in place (not yet merged); no new ADR, no glossary change. The SPEC.md and log changes go into #78 and #80, in later `/implement` sessions.
- **Where it was wrong:** the earlier session wrote gaps into four expected logs rather than ask whether the design could avoid the race; the owner's question prompted this session.
- **Caught by:** the owner, rereading #80.
