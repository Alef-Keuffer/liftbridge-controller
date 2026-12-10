# Source panel built: #220–#224

- **Who:** Alef Keuffer, test driver (Ada owner)
- **Tools:** T3 Code (Claude Code, Opus 5.5) with implementer subagents in their own worktrees; `mattpocock-skills:implement-spec`, `mattpocock-skills:tdd` (each implementer), `mattpocock-skills:code-review`, `mattpocock-skills:pr`
- **Goal:** Implement the source panel tickets #220, #221, #222, #223 and #224.
- **Context given:** the five issues and their blocking links, [ADR-0015](../docs/adr/0015-showcase-replays-captured-runs.md) (source panel amendment), [docs/grilling/2026-12-10-source-panel.md](../docs/grilling/2026-12-10-source-panel.md), AGENTS.md, `site/`.
- **Prompt (summary):** `/implement-spec` on #220–#224 as test driver, on the integration branch `feat/implement-issues-220-224`, in the tickets' blocking order (#220, then #221, then #222 and #223, then #224), with the snapshots recaptured where the tickets say, then a two-axis code review and its fixes.
- **Outcome:** accepted. Each ticket was built test-first in its own worktree and fast-forwarded onto the integration branch.
  - #220: `site/capture.py` and `site/capture_model.py` copy the cited files into `site/runs/src/` and `site/runs/model/src/`, clearing them first, and refuse uncommitted cited files; snapshot recaptured.
  - #221: `site/source.js` (drawer) and `site/source-core.js` (pure block ranges), highlight.js 11.11.1 from cdnjs with the `github` theme and site TLA+ and mermaid grammars; `node --test site/` added to `ci.yml` and TEST.md 3.2.
  - #222: drawer state in `#src=…&tab=…` and `localStorage` (`src:player:<run>`, `src:player:model:<trace>`, `src:model`), storage guarded.
  - #223: the drawer on `model.html` and the player's model mode; each trace step carries the `file` and `line` of its action; traces recaptured. The demo modules (`model/demos/*.tla`) are shipped too, so mutant actions such as `T3_BrokenRevokeOpen` also link; the ticket names only `model/LiftBridge.tla`, but its criterion asks for every action step.
  - #224: rendered Markdown view (marked 15.0.12) with a Rendered/Code toggle written to the hash, line ranges per block and table row, raw HTML escaped, mermaid 11.6.0 (`neutral`, `securityLevel: "strict"`) loaded only for tabs with a diagram.
  - Review fixes: a dirty-tree refusal in `site/tlctrace.py`, the `github` theme on `model.html`, a missing-file message that gives the `file://` advice only on `file:`, one `drawer.link` click handler, `data-lines` on rendered blocks, one `git` helper, TEST.md 3.2 sentence updated.
  - Nothing was copied from the airlock or elsewhere; the airlock has no counterpart. No `Verifies:`/`Implements:` ids: the site serves no SPEC or TEST id.
- **Where it was wrong:** the first #223 pass left the demo action `T3_BrokenRevokeOpen` unlinked; the first build left `model.html` without the highlight.js theme, `tlctrace.py` without the dirty-tree guard, and one `file://` message for every load failure.
- **Caught by:** the orchestrator reading #223's report against its criteria; the `mattpocock-skills:code-review` standards and spec reviewers for the rest.
