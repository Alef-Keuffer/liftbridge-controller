# AA contrast for the site's dark Mermaid edge labels and the canal labels

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** Claude Code (Claude Opus 5.5) in T3 Code; skills `user:implement`, `mattpocock-skills:code-review` and `mattpocock-skills:pr`, following the project's `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** preparation #486, which blocks #473's contrast lint rule
- **Context given:** issue #486, `site/source.js`, `site/bridge.css`, `site/bridge.js`, `site/site.css`
- **Prompt (summary):** launched by `/run-waves`: implement #486 as shared tooling, then open its pull request.
- **Outcome:** accepted. `SourceDrawer.mermaid()` gives Mermaid's dark theme `edgeLabelBackground: "#333"` (#ccc on #333, 7.9:1). The labels over the canal ("approach ↑" and "channel" at `x="320"`, and "boat signal" at `x="378"`, whose first letters overlap the canal) take `--foreground` (11.1:1 light, 7.0:1 dark, computed from the theme tokens). `./check` passes. Contrast was computed from the tokens, not measured in a browser.
- **Where it was wrong:** the first fix missed "boat signal", which starts on the canal.
- **Caught by:** the code-review skill's spec reviewer.
