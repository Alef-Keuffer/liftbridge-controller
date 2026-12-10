# Grilling record: a source panel for the showcase's traceability links

Held on 2026-12-10 in T3 Code (Claude Code harness, Claude Opus 5.5) by Alef Keuffer. It extends the showcase of [ADR-0015](../adr/0015-showcase-replays-captured-runs.md) and changes no state machine, property or scenario. Cite its questions as "Source panel, Q1". The decision is recorded as an amendment to ADR-0015.

**The problem.** Each id in the player links its `SPEC.md` row, TLA+ action, Ada code and AUnit tests as GitHub permalinks that open in a new tab (`site/player.html`, `showIds`). A visitor leaves the replay to read one line. The panel shows the file at that line inside the page instead.

**Facts checked before deciding.**

- `site/runs/ids.json` holds `base` (a blob permalink prefix pinned to the capture's SHA) and, per id, `[path, line]` pairs. It cites 37 files, 568 KB in all: `SPEC.md`, `TEST.md`, `model/LiftBridge.tla`, and Ada sources and tests under `ada/src/` and `ada/tests/src/`.
- `site/model.html` links each invariant and property to `model/LiftBridge.tla` at the model capture's own SHA (`site/runs/model.json`), which differs from the scenario capture's SHA.
- The player's model mode links only the commit.
- `SPEC.md` has 7 mermaid fences (lines 95–480), `TEST.md` 3 fences. Neither has raw HTML outside code spans and fences.
- `site/site.css` defines light tokens only (`--muted`, `--primary`, …); the site has no dark mode.
- The repo has no Node tooling; `ci.yml` runs `python -m unittest discover site`. `ubuntu-latest` ships Node, whose built-in `node --test` needs no package.
- highlight.js has Ada and Markdown grammars, none for TLA+ or mermaid.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1, Q8 | Each capture copies the files it cites next to its data: `capture.py` into `site/runs/src/<path>`, `capture_model.py` into `site/runs/model/src/<path>`, clearing its own `src/` first. | Rejected: fetching `raw.githubusercontent.com` at view time (needs the network, not what was captured) |
| Q2, Q10 | A non-modal drawer on the right with tabs, one per file. Clicking another line of an open file switches to its tab and moves the highlight. × closes a tab; closing the last closes the drawer. No tab limit; the tab strip scrolls sideways. | Rejected: a fixed split pane, a modal |
| Q3, Q13 | Each tab's header shows `path:line`, the view toggle and "Open on GitHub ↗" to the pinned permalink. A file that fails to load (`file://`, a file the capture lacks) shows that message and the same link. | No automatic redirect: a window opened after an `await` is popup-blocked |
| Q4, Q22, Q23 | highlight.js from cdnjs, pinned, `github` theme. Small TLA+ and mermaid grammars registered by the site. In Markdown's code view each fence body is coloured with its own language. | Libraries recorded in ADR-0015 |
| Q5, Q11 | Markdown files have two views per tab: rendered (`marked`, pinned) and code. `SPEC.md` and `TEST.md` open rendered. Each top-level block carries its source line range; a table line highlights its `<tr>`. | |
| Q6, Q22 | The cited line is centred vertically with a strong band; its context, the blank-line-bounded block, gets a light band. A fence is always one context block, in both views. | Rejected: fixed ±N lines; per-language parsing |
| Q7, Q9 | One component, `site/source.js` with its pure part in `site/source-core.js`, styles in `site.css`, used by `player.html` (both modes) and `model.html`. | |
| Q12 | Raw HTML in Markdown is shown escaped (`marked`'s `html` renderer), so repo text never runs as script. | Rejected: DOMPurify, a library for what one renderer override does |
| Q14, Q19 | The open tabs, each tab's view, the active tab and the drawer live in the hash, `#src=<path>:<line>:<r\|c>;…&tab=<i>`, updated with `history.replaceState`. A non-empty hash wins on load, so a shared link reopens the same panel. | No history entries |
| Q10, Q18 | The same state is kept in `localStorage` per page and scenario (`src:player:<run>`, `src:player:model:<trace>`, `src:model`) and restored on load when the hash is empty. Tabs whose file is not in the capture are dropped. Every storage access is guarded. | Changing scenario keeps the `?run=` navigation |
| Q15 | Below about 700 px the drawer takes the full width. | |
| Q20 | Mermaid (cdnjs, pinned, `neutral` theme) is loaded only when a rendered tab holds a diagram; a line inside one highlights the whole diagram. | |
| Q17, Q21 | `test_capture.py` and `test_capture_model.py` check every cited file is copied and stale ones removed. `source-core.js` (block ranges, line to block or row, hash and storage encoding) is tested with `node --test site/`, added to `ci.yml` and to TEST.md section 3.2. The DOM part is checked by hand in a browser. | No npm package |
| Q16 | ADR-0015 is amended; no new ADR. GLOSSARY.md is unchanged: the panel is tooling. | |
| Q17 | Test-driver work of the Ada owner, as ADR-0015. | |

## Draft tickets (for the ticketing session to take or change)

| Role | Ticket | Blocked by |
| :- | :- | :- |
| test driver (Ada) | Captures copy cited sources into `site/runs/src/` and `site/runs/model/src/`, with tests; recapture (Q1, Q8, Q17). | — |
| test driver (Ada) | Source drawer with tabs, code view with highlight.js and the TLA+ and mermaid grammars, line and context bands, GitHub link and load failure, hash and `localStorage` state, used by `player.html` and `model.html`; `source-core.js` under `node --test` in CI (Q2–Q4, Q6, Q7, Q9, Q10, Q13–Q15, Q18, Q19, Q21–Q23). | 1 |
| test driver (Ada) | Rendered Markdown view with `marked`, escaped raw HTML, block and table-row highlight, lazy mermaid (Q5, Q11, Q12, Q20). | 2 |
