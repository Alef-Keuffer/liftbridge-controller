# Session tools moved under tools/

- **Who:** Alef Keuffer; no bridge role (session tooling)
- **Tools:** Claude Code, Claude Opus 5.5; skills `implement` (user skill in `~/.claude/skills/`, no plugin namespace), `mattpocock-skills:code-review`
- **Goal:** #390, move `commentdiff/`, `finishsession/` and `nextwave/` under `tools/`
- **Context given:** issue #390; Q2 of `docs/grilling/2026-12-16-top-level-folders.md`
- **Prompt (summary):** `/implement #390`.
- **Outcome:** accepted. The three folders moved with `git mv`; `./check`, `ci.yml`, the Stop hook in `.claude/settings.json`, AGENTS.md, RETROSPECTIVE.md, `java/implementation-plan.md`, the scripts' usage lines, the nextwave README and the path strings in `test_nextwave.py` now name `tools/`. The recorded `gh` output in `tools/nextwave/testdata/` and the history (grilling records, ADRs, agent log) keep the old paths. Same 63 tests before and after (commentdiff 6, finishsession 27, nextwave 30); `./check` passes. The bodies of #372, #373 and #374 now name `tools/nextwave/`. Nothing copied from the airlock.
