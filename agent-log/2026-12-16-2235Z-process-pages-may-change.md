# A documentation-only rebuild may change any Process page

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Opus 5.5); `implement` and `code-review` (user skills in `~/.claude/skills`)
- **Goal:** #421, let a Process page generated from the process revision differ between two process revisions without failing the shared build test, unblocking #309 and #311
- **Context given:** issue #421 and its comment, `AGENTS.md`, `showcase/build/test_build.py`, `showcase/build/offline.py`
- **Prompt (summary):** `/implement #421 as test driver`
- **Outcome:** accepted. `test_documentation_only_rebuild_changes_process_evidence_only` now compares every file of the two builds, requires `overview/index.html` and `process/index.html` to change, and fails on any other changed file outside `process/`. Its checks on the captured and process evidence blocks are unchanged. Checked by hand with a throwaway nested `build.py` that writes the revision: under `showcase/process/` the test passes, under `showcase/overview/` it fails naming the file; the probe was then deleted. No page folder changed. Nothing was copied from the airlock.
- **Where it was wrong:** while probing, it ran `git checkout` on the test file it had just edited and lost the edit.
- **Caught by:** the empty `git diff --stat` printed by the same command; the edit was applied again before any commit.
- **Harness fix:** none; the standing guidance to protect uncommitted work before running git commands that touch the tree already covers it.
