# Show each claim's evidence at its own revision

- **Who:** Alef Keuffer, test driver (ADR-0015)
- **Tools:** T3 Code with Claude Opus 5.5, user-supplied `implement` and `pr`, `mattpocock-skills:tdd`, `mattpocock-skills:code-review`
- **Goal:** [#298](https://github.com/Alef-Keuffer/liftbridge-controller/issues/298), evidence controls that tell a capture's revision from the process revision.
- **Context given:** AGENTS.md, GLOSSARY.md, ADR-0015, ADR-0016, grader experience Q13, Q14, Q20, Q43, Q45 and Q49, pages/offline.py and its tests.
- **Prompt (summary):** Implement #298 as test driver, push and open a PR.
- **Outcome:** Accepted after review. pages/offline.py turns each Overview link with `data-excerpt` into an evidence control: the one cited line, a `?plain=1#L<n>` GitHub permalink, and the date and commit of its source. SPEC.md and TEST.md lines come from the capture in site/runs (66a6c80), RETROSPECTIVE.md lines from `--process`. A missing file, or an excerpt found on zero or several lines, stops the build. Tests build at f0df2e7 and 96f683b, where the arrival-order line moves from 41 to 39: only overview/index.html changes, and the capture controls stay byte-identical (D8, D10). Chrome opens a control offline with no external request. Nothing copied from the airlock. Ruff, unittest for pages and site, Node and Chrome passed; the live test was skipped because no bridge_main was built.
- **Where it was wrong:** It named the cited text "passage", which GLOSSARY.md lists as a word to avoid for the Channel. It tagged tests `Verifies: D10` that do not check verdicts. It assumed the lessons line was unchanged at 96f683b, but a link anchor there differs.
- **Caught by:** Standards review, and the rebuild test.
- **Harness fix:** None. The glossary already lists the word.
