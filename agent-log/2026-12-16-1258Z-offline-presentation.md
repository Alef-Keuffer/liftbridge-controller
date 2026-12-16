# Build and review the report offline

- **Who:** Alef Keuffer, test driver (ADR-0015)
- **Tools:** T3 Code with Codex GPT-6.3-astra, user-supplied `implement`, `mattpocock-skills:tdd`, `mattpocock-skills:code-review`, `mattpocock-skills:pr`
- **Goal:** [#297](https://github.com/Alef-Keuffer/liftbridge-controller/issues/297), a repeatable local presentation while Pages serves the current site and Classic.
- **Context given:** AGENTS.md, GLOSSARY.md, SPEC.md, TEST.md, ADR-0015 and ADR-0016, grader experience Q14, Q20 and Q49–Q52a, existing Pages and Chrome tests.
- **Prompt (summary):** Implement #297 as test driver, push and open a PR.
- **Outcome:** Corrected after review. [Local instructions](../pages/README.md) cover the generator, S1 replay (D8, J1, J2), captured Ada and SPEC diagrams. The build copies site/runs unchanged, adapts the HTML, CSS and scripts from overview/, simulation/ and site/ for local assets, versions and process evidence, and keeps the redesign out of Pages. No airlock files copied. Copied Mermaid 11.6.0, Marked 15.0.12 and highlight.js 11.11.1 (common bundle, Ada and both GitHub styles) unchanged from cdnjs into pages/vendor/, flattening paths. Copied the Latin 500 normal WOFF2 from @fontsource/source-serif-4 5.2.5 and all four licences unchanged from the corresponding npm archives, renaming licences by package. Git reports trailing spaces inside the supplied Mermaid bundle. Ruff, five Python suites, Node and Chrome passed, including live replay using a prebuilt executable from another worktree with identical Ada sources.
- **Where it was wrong:** GitHub permalink labels also warned on local drawer controls. The process date could advance without flagging changed evidence.
- **Caught by:** Spec review and regression tests.
- **Harness fix:** Check local and outbound links separately in Chrome and generate against an earlier retrospective to exercise the review warning.
