# nextwave.py lists ready tickets and their waves

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `implement` (user skill), `tdd` (user skill), `code-review` (user skill)
- **Goal:** #370, `nextwave/nextwave.py`: readiness, selection, waves and prompts
- **Context given:** issue #370; the wave launcher record, `docs/grilling/2026-12-16-wave-launcher.md`, Q1, Q2, Q4, Q5, Q5b, Q6, Q9, Q10; `finishsession/` as the model for a script tested and run by `./check`
- **Prompt (summary):** `/implement #370`.
- **Outcome:** accepted. `nextwave/nextwave.py` reads open issues (GraphQL, with blockers and sub-issue counts) and open PRs through `gh`, lists the ready tickets with a prompt each, the skip reasons of selected tickets, and the waves; a wave over 8 tickets warns on stderr. Tests in `nextwave/test_nextwave.py` replay `gh` output recorded on 2026-12-16 (`nextwave/testdata/`). `./check` and CI run them; ruff lints the script. The structure (module docstring, `ToolError`, exit 2) is copied from `finishsession/finishsession.py`, adapted to a read-only script.
- **Where it was wrong:** two test expectations were miscounted from the recorded data (titles containing "nextwave", a second blocker of #367); the first run also printed a blank line for an empty plan, now `No wave.`. The first commit added the tests to `./check` but not to CI.
- **Caught by:** the tests (red before green); the code review's standards pass caught the missing CI step.
- **Harness fix:** none.
