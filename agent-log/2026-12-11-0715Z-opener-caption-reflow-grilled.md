# Opener caption reflow grilled into a ticket draft

- **Who:** Alef Keuffer, no bridge role (site)
- **Tools:** T3 Code (Claude Code harness, Claude Opus 5.5); skills `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling` and `mattpocock-skills:domain-modeling`
- **Goal:** stop the landing page from shifting vertically while the S1 opener plays
- **Context given:** `site/index.html`, `site/bridge.js`, `site/player.html`, the captured S1 run in `site/runs/`, `docs/grilling/2026-12-10-step-scroll.md`
- **Prompt (summary):** the player on the published site autoplays, which is fine, but its text changes reflow the page; grill the fix.
- **Outcome:** accepted. The cause is the opener's log line (`#openerLine`) wrapping to one or two lines depending on its length; it gets its own one-line row with an ellipsis, checked by hand. Record: `docs/grilling/2026-12-11-opener-caption-reflow.md`. No code changed; the fix is for an `/implement` session.
