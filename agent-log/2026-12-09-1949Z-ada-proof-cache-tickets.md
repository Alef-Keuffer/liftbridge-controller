# Tickets for the shared GNATprove cache and focused proofs

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code (Claude Code), Claude Opus 5.5; `mattpocock-skills:to-tickets`
- **Goal:** turn the grilling record `docs/grilling/2026-12-09-ada-proof-cache.md` into tickets
- **Context given:** the grilling record, `ada/bridge.gpr`, `ada/AGENTS.md`, `.github/workflows/ada.yml`, TEST.md §3.2
- **Prompt (summary):** run `/to-tickets` on the grilling record, in the test driver role.
- **Outcome:** accepted. Two tickets, neither blocking the other: #216 (shared proof cache in `bridge.gpr` defaulting to `$HOME/.cache/gnatprove`; CI drops its own flag) and #217 (`ada/AGENTS.md`: prove only the edited unit while iterating). The user accepted the recommendation to leave TEST.md §3.2 unchanged, because the cache switch is tooling, not part of the proof contract (spec freeze, ADR-0012). The switch is listed in `ada/AGENTS.md` instead.
