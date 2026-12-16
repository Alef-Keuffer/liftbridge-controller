# The offline build runs a nested page's build.py

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5); `tdd` and `code-review` (user skills in `~/.claude/skills`)
- **Goal:** #409, run every `build.py` under a section in the offline build, so #309 can generate its metrics from its own folder
- **Context given:** issue #409, `AGENTS.md`, `showcase/build/offline.py`, its tests and README
- **Prompt (summary):** `/implement #409 as test driver`
- **Outcome:** accepted. `build_section` runs each `build.py` in the section on its copied folder, parents before children, and stops naming a failing script. There are two new tests in `showcase/build/test_build.py` and one README sentence. The existing tests pass unchanged, and `./check` passes. Nothing was copied from the airlock.
