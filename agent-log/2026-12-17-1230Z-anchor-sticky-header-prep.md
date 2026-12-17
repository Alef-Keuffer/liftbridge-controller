# Anchor and sticky-header fixes outside Traceability, for #471's lint rules

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** Claude Code (Claude Opus 5.5) in T3 Code; skills `user:implement`, `mattpocock-skills:code-review` and `mattpocock-skills:pr`, following the project's `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** preparation #491, which blocks #471's `anchor`, `linked-ids` and `sticky-header` lint rules
- **Context given:** issue #491; #471's rule files, kept in commit f65b11b
- **Prompt (summary):** launched by `/run-waves`: implement #491 as shared tooling, then open its pull request.
- **Outcome:** accepted. Overview: the "Scenarios passed per check" link targets the table (`#passed`), not its `tbody`, so it lands clear of the sticky header row. Verification: the "Required check" table leaves its `.scroll` box, so its header sticks to the window at 390×844; `methods.js` scrolls to the fragment again once the capture has filled the page above it, so `#forced` lands in view. `site/trace.html`: the `Id` table leaves `.trace-box`, drops its `min-width` and lets its links wrap, so its header sticks to the window; at 700 px and below its eleven columns stack, each cell labelled with its column, so the page fits 390 px (main's `overflow` rule). After merging `main`, #470's new "Capture summary" link (`#facts`) landed with the "passed" table's sticky header sliding under the site header; that table is four rows, so its header no longer sticks (`overview.css`). Checked by copying f65b11b's three rule files into `showcase/build/lint/rules/` uncommitted and linting the four pages at the pull request viewports with every rule: five violations before, none after. The rule files were removed again; #471 adds them.
- **Where it was wrong:** the first re-landing ran after the inspector rewrote the hash to `#forced=`, so it found no target. The first trace fix let the page scroll sideways at 390 px.
- **Caught by:** measuring the landing in a browser tab after the lint still failed at 1920×1080; the code-review spec reviewer and main's `overflow` rule in `./check`.
- **Harness fix:** none.
