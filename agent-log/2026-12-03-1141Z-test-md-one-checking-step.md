# Pointed TEST.md and AGENTS.md at one Python checking step

- **Who:** Alef Keuffer, oracles
- **Tools:** T3 Code with Claude Code (Claude Opus 5.5); skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** Issue #46: bring TEST.md and AGENTS.md in line with ADR-0008
- **Context given:** issue #46, `TEST.md`, `AGENTS.md`, `SPEC.md`, `docs/adr/0005-shared-safety-checker.md`, `docs/adr/0008-one-python-step-checks-every-implementation.md`, the [grilling record](../docs/grilling/2026-12-03-architecture-review.md) of 2026-12-03; no code opened
- **Prompt (summary):** `/implement #46 as oracles`.
- **Outcome:** Accepted. TEST.md section 3 defines actual log, run and violation log; 3.1 says the test driver only writes the actual logs; 3.2 names only the shared safety checker, and describes `scenariocheck/` (command, run files, 10-run rule and tally, missing and stray logs, exit codes, Python 3.8, run last by each implementation's one command) and its linting and CI (Q17); 3.3 names the run files. AGENTS.md drops the check in each language. SPEC.md D10, which TEST.md 3.2 cites and which still asked for two checks that agree, was changed too, outside the ticket's named files. The two-axis review found the false claim that the terms were "used only in this section", the Ruff and CI paragraph missing `scenariocheck/`, and AGENTS.md's undefined "one command"; all three were fixed.
- **Where it was wrong:** the first draft said the new terms were used only in section 3, though section 1 uses them, and left the linter paragraph naming `safetycheck/` alone.
- **Caught by:** the `mattpocock-skills:code-review` sub-agents
