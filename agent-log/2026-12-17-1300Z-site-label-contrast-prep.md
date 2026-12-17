# AA contrast for the site's dark Mermaid edge labels and the canal labels

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** Claude Code (Claude Opus 5.5) in T3 Code; skills `implement` (user skill), `mattpocock-skills:code-review`, `mattpocock-skills:pr`, the project's `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** preparation #486, which blocks #473's contrast lint rule
- **Context given:** issue #486, `site/source.js`, `site/bridge.css`, `site/bridge.js`, `site/site.css`
- **Prompt (summary):** launched by `/run-waves`: implement #486 as shared tooling, then open its pull request.
- **Outcome:** `SourceDrawer.mermaid()` gives Mermaid's dark theme `edgeLabelBackground: "#333"` (#ccc on #333, 7.9:1). The two labels over the canal ("approach ↑" and "channel", the only `.label` texts at `x="320"`) take `--foreground` (11.1:1 light, 7.0:1 dark, computed from the theme tokens). `./check` passes. Contrast was computed from the tokens, not measured in a browser.
