# The offline report discovers its sections and runs each one's build.py

- **Who:** Alef Keuffer; test driver
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `implement` (user skill), `tdd` (user skill), `code-review` (user skill)
- **Goal:** #366, discovered sections and per-page builds
- **Context given:** issue #366; the parallel tickets record, `docs/grilling/2026-12-16-parallel-tickets.md`, Q2 and Q9
- **Prompt (summary):** `/implement #366 as test driver`.
- **Outcome:** accepted. `pages/offline.py` finds every top-level folder holding a page that loads `overview/report.js`, copies its pages, scripts and styles with their sub-folders (offline links adjusted to the depth), cites excerpts on any page that holds them, runs `<section>/build.py FOLDER SHA DATE` when present, and names no section. `pages/timeline.py` and its test moved to `process/build.py` and `process/test_build.py`; the shared excerpt helpers moved to `pages/excerpt.py`. A new test builds a fake section with a nested folder and a `build.py`; the repeatable-build test checks every discovered page instead of a hand list. The offline build at HEAD is byte-identical to the one before the change. The timeline description moved from `pages/README.md` to the new `process/README.md`, and the page walk-through became a pointer to each section's README. `./check` and CI run `unittest discover process`.
- **Where it was wrong:** a first draft of the repeatable-build test counted one folder per section, which a section's sub-folder (#310) would break. The first commit dropped the README walk-through's S1 Ada and SPEC tabs check instead of moving it, and the moved timeline test imported `GITHUB` through a path change made by another import.
- **Caught by:** a reread before running it; the code review's spec and standards passes. The S1 check moved to `overview/README.md`; the test now names the GitHub URL itself.
- **Harness fix:** none.
