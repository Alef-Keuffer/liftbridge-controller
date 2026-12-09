# Ada proof cache decided: shared GNATprove file cache and focused proofs

- **Who:** Alef Keuffer, no bridge role (tooling grilling session; no code written)
- **Tools:** T3 Code (Claude Code, Opus 5.5), `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`
- **Goal:** Find out whether Ada/SPARK proofs are cached and whether their time and CPU use are reasonable in `/implement` sessions.
- **Context given:** `ada/bridge.gpr`, `ada/alire.toml`, `ada/AGENTS.md`, `.github/workflows/ada.yml`, TEST.md section 3.2, earlier agent-log entries (CI speedup tickets #160 and #161, #191).
- **Prompt (summary):** Ada SPARK seems to take too long in `/implement` sessions: are we caching, and is the time and CPU use optimal?
- **Outcome:** accepted. Measured locally: a cold proof of 2720 checks takes 239 s wall (2257 s CPU), a fresh `obj/` with a filled shared cache 3.8 s; two concurrent writers to one cache both succeeded. Decided a `bridge.gpr` cache switch driven by `GNATPROVE_CACHE_DIR` (default `$HOME/.cache/gnatprove`), focused per-unit proofs while iterating, and `-j0` kept. Record: [docs/grilling/2026-12-09-ada-proof-cache.md](../docs/grilling/2026-12-09-ada-proof-cache.md). Tickets left to `/to-tickets`.
