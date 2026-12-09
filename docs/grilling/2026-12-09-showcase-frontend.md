# Grilling record: a showcase frontend for the Ada/SPARK implementation

Held on 2026-12-09 in T3 Code (Claude Code harness, Claude Opus 5.5) by Alef Keuffer, after the spec freeze. It decides a frontend that shows the project; it changes no state machine, property or scenario. Cite its questions as "Showcase, Q1". The decision is [ADR-0015](../adr/0015-showcase-replays-captured-runs.md).

**The problem.** The project has a proved Ada/SPARK implementation, a TLA+ model and traced requirements, but nothing a visitor can watch. `site/` holds one hand-written page, `s1.html`, that plays S1's expected log.

**Facts checked before deciding.**

- `site/` (`index.html`, `s1.html`, `site.css`) deploys to GitHub Pages through `.github/workflows/pages.yml` on changes to `site/**`. `s1.html` embeds S1's expected lines and draws the bridge in SVG.
- `bridge_main` reads the scenario path, the output path and `speed` on stdin (`ada/src/driver/bridge_main.adb`) and writes one actual log to `ada/target/scenarios/<name>.actual.txt`; each line ends with `# <bridge ms> ms`.
- Each expected-log line names its transition in a comment (`# T14`); its header carries a `Verifies:` list.
- Ada's three controllers carry `Implements: T1` … `T36` (all but the withdrawn T21), several citing `model/LiftBridge.tla` lines; AUnit tests in `ada/tests/src/` carry `Verifies:`.
- `model/LiftBridge.tla` tags each action `\* Implements: T<n>` and names it `T<n>_...`; it keeps physical variables (`hwSpanPos`, `hwBarriers`, `hwRoadLight`, `hwBoatSignal`, `spanCars`, `approachBoats`, `channelBoats`); its timers are booleans, so it has no time.
- `tracecheck.align(log, expected)` returns, for each expected line, the position of the actual line it matched.
- `tlc.yml` pins TLC v1.7.4, which has no JSON trace export; TLC prints a trace only when a check fails.
- `ci.yml` runs Python 3.8, `ruff` and `unittest discover` per Python folder.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Audience: both the class at the presentation and the public on GitHub Pages. | The public part must be static |
| Q2 | Replay committed actual logs for the public site; a local live mode on top. | Rejected: Ada talking to the browser (a fourth `SPARK_Mode => Off` boundary, ADR-0014) |
| Q3, Q19 | Every ticket is test-driver work of the Ada owner; none touches `ada/src/`, `SPEC.md`, `scenarios/` or `model/LiftBridge.tla`. | No new role, no AGENTS.md change |
| Q4 | One generic player, `site/player.html?run=<scenario>`, reusing `s1.html`'s drawing and CSS; `s1.html` is retired. | Rejected: a page per scenario |
| Q5 | `site/capture.py` copies `ada/target/scenarios/*.actual.txt` into `site/runs/` with the commit SHA and date; the snapshot is committed. | Rejected: building Ada in `pages.yml` |
| Q6 | The page shows only what log lines say; it holds no copy of the state machines. The sentence under the scene names the transition from the matched expected line. | |
| Q7 | Each run shows the `tracecheck` and `safetycheck` verdicts from capture time; nothing is rechecked in JavaScript. | |
| Q8 | Every scenario in `scenarios/`; a run picker where a scenario has alternatives. | |
| Q9 | A line's id panel links its `SPEC.md` row and every Ada location tagged `Implements:`, as permalinks pinned to the captured SHA. | Index built by scanning tags at capture |
| Q10 | Ids come from the expected line that `tracecheck.align` (imported unchanged) matched; a line in a `...` gap or matching an uncommented line has none. | Rejected: matching message text |
| Q11, Q14 | The run header shows the scenario's `Verifies:` list; the id panel also lists the AUnit tests tagged `Verifies:` with that id. | |
| Q12 | `site/serve.py`, stdlib `http.server` on `127.0.0.1`, writes a scenario file from a form, runs `bridge_main` at `speed = 10`, and plays the log with the `safetycheck` verdict only. | No expected log, so no per-line ids |
| Q13 | The id panel also links the TLA+ action tagged `\* Implements:` with that id. | |
| Q15 | An "About the model" page: `LiftBridge.cfg`'s invariants and properties linked to their definitions, plus the distinct-state count and date of a captured TLC run. | |
| Q16 | A model mode of the player steps through witness traces (trap configs in `model/demos/` over the unchanged model) and one mutant counterexample (`model/demos/BrokenBarriers.tla`); the drawing uses the physical variables only, the controller states in a side panel. `capture.py` parses TLC's text trace. | Untimed: steps, not playback |
| Q17 | `tlc.yml` asserts that each demo fails with its named invariant. | |
| Q18 | Five tickets, in order: replay player and capture; traceability panel; model page; TLA+ trace mode and demos; live mode. | Each ships something showable |
| Q20 | `unittest` tests in `site/`, `python -m unittest discover site` in `ci.yml`; Python 3.8, `ruff`. | |
| Q21 | Vanilla HTML, CSS and JS by default, no build step; a frontend library is allowed where it clearly improves the site, recorded in ADR-0015. | The owner leaves this to judgment |
| Q22 | ADR-0015 records the boundary. | |
| Q23 | GLOSSARY.md is unchanged; capture, witness trace and mutant model are tooling terms, defined in ADR-0015. | |

## Draft tickets (for the ticketing session to take or change)

| Role | Ticket | Blocked by |
| :- | :- | :- |
| test driver (Ada) | Generic replay player and `site/capture.py` with verdicts and SHA, every scenario, run picker; retire `s1.html` (Q4–Q8, Q20, Q21). | — |
| test driver (Ada) | Traceability: per-line ids via `tracecheck.align`; id panel with SPEC, TLA+, Ada and AUnit permalinks; run header `Verifies:` (Q9–Q11, Q13, Q14). | 1 |
| test driver (Ada) | "About the model" page with captured TLC statistics (Q15). | 1 |
| test driver (Ada) | TLA+ trace mode: trap configs and `BrokenBarriers.tla` in `model/demos/`, parsed traces, `tlc.yml` asserts each fails (Q16, Q17). | 3 |
| test driver (Ada) | Local live mode, `site/serve.py` (Q12). | 1 |
