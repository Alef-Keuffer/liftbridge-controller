# Grilling record: the player's traceability and design

Held on 2026-12-10 in T3 Code (Claude Code harness, Claude Opus 5.5) by Alef Keuffer. It extends the showcase of [ADR-0015](../adr/0015-showcase-replays-captured-runs.md) and changes no state machine, property or scenario. Cite its questions as "Player traceability, Q1". The decisions that cross ADR-0015's boundary are recorded as its second amendment.

**The problem.** The player (`site/player.html`) shows which ids a log line carries, but not what the scenario's expected log says about that line, not where an id is exercised across scenarios, and not the strongest evidence the Ada code has: its proved contracts. Its layout hides the log below the fold on a desktop and shrinks the drawing's labels past reading on a phone.

**Facts checked before deciding.**

- 726 of the 1456 captured actual lines carry no id: their expected line has no comment, or a comment that names a constant (`# BARRIER_TIME`), or they fall in a `...` gap.
- The player shows no part of the matched expected line: not its narration (`# T1: car 1 drives onto the span`), its label (`t1:`), its bound (`within 30000 of t1`), nor whether the line fell in a gap. Its sentence is generic ("Road controller receives SpanOccupied.").
- `provenance()` splits the `Verifies:` list with a regex, so "P1 to P5" makes buttons for P1 and P5 only.
- No page leads from an id to the scenarios and lines that exercise it. Of the 137 ids in `site/runs/ids.json`, 96 have no TLA+ location, 58 no AUnit test and 42 no Ada location; the site never shows these gaps.
- `capture.py` (`tags`, `id_index`) reads only `Implements:` and `Verifies:` tags. The three controller specs label 29 cases of `Step`'s postcondition with bare ids (`river_controller.ads:209`, `--  T23 (model/LiftBridge.tla lines 650-655):`; road 12, river 9, span 8), which SPARK proves and the panel never shows.
- The panel ranks every Ada location alike. T23 lists `river_controller.adb:3` (the package's 30-id list), `river_controller.ads:96` (the 30-id list on `Step`) and `river_controller.adb:37` (the `when Approach_Clear` branch itself).
- Play steps every 700 ms, whatever the captured `ms` gaps; `StartTimer` and `StopTimer` lines change nothing on screen; the site has no dark mode and no keys.
- Screenshots of the deployed player: at 1536×960 the controls sit at y = 952 and the log starts at 1105, below the fold; the scene card keeps an empty band for its reserved chip rows. On an iPhone 12 Pro the SVG labels render at about 7 px and the `Verifies:` list takes five lines.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Traceability and design both, traceability first. | |
| Q2 | Each actual log row shows the expected line `tracecheck.align` matched: its narration, its label, its `after`/`within` bound with the measured time against it, or a gap marker for a line in a `...` gap. The scene's sentence uses the narration when there is one. | Captured by `capture.py`; the measured time is display arithmetic on two captured `ms`, nothing is rechecked (Showcase, Q7) |
| Q3 | A page, `site/trace.html`, lists every SPEC.md and TEST.md id with its locations (SPEC, TLA+, Ada, SPARK proof, AUnit) and every scenario line that exercises it, each linking to the player at that step and the drawer. An empty cell says "none"; the page judges no gap. | Built by `capture.py` from data it has |
| Q4 | `capture.py` expands ranges in `Verifies:` ("P1 to P5" gives P1 … P5); the page keeps the original text in a tooltip. | A bug fix, at capture |
| Q5 | The step is in the hash (`step=17`), beside the drawer's `src=` and `tab=`, written with `replaceState` as Source panel, Q14. | Deep links from the trace page, PRs, the presentation |
| Q6 | Play follows the captured `ms` gaps at a chosen speed (1×, 4×, 16×); a gap longer than 3 s at that speed is shortened to 3 s and labelled "+N s". | Rejected: a fixed 700 ms per step, which hides timing |
| Q7 | Each controller box shows its running timer, from `Out(X, StartTimer(n))` to `StopTimer` or its expiry line, with the time left from the captured `ms`. | Derived from log lines only (Showcase, Q6) |
| Q8 | Dark mode from the tokens in `site.css`; keys ← → (step), space (play or pause), Home and End. The id panel card goes: a line's ids become chips under the sentence; a chip opens the id's first precise location in the drawer and a popover lists the rest. | |
| Q9 | The deployed player was screenshotted at desktop and phone width before the layout decisions. | Facts above |
| Q10 | The run header has three buttons that open in the drawer: the scenario file (`scenarios/<name>.txt`), its expected log, and its TEST.md row. Each row's expected-line annotation opens the expected log at that line. `capture.py` copies these files into `runs/src/`; the drawer colours expected logs with a small site grammar (comments, labels, `within` and `after`). | |
| Q11 | The 29 postcondition case labels in the controller specs get an explicit `Verifies:` tag, a comment-only change made by the controller role. `capture.py` shows a `Verifies:` tag in `ada/src/` in a column of its own, "SPARK proof", apart from "AUnit". | A proved contract checks the code against its transition, as AGENTS.md's `Verifies:` means. Rejected: recognising the bare `--  T23 (` pattern, which invents a tag syntax AGENTS.md lacks. Crosses ADR-0015's boundary; amendment |
| Q12 | `capture.py` marks a tag unit-level when the code it annotates is a `package`, `package body` or subprogram declaration, and precise otherwise (a branch, a statement, a contract case). The panel lists precise locations first and folds unit-level ones into one smaller "also listed by" line. Nothing is dropped. | Classified by what is declared, not by how many ids a tag lists |
| Q13 | From about 1100 px, two columns: the run header, scene and controls on the left; on the right, sticky at the viewport's height, the log filling it and the three controller boxes. Narrower, one column with the log above the boxes. | Drawing, Step and log on one screen |
| Q14 | The drawing's labels keep about 11 px rendered at any width, sized from the container as the chips are; below 500 px, labels that no longer fit are dropped, the chips carrying the same facts. | Only where it reads better |
| Q15 | The `Verifies:` list becomes a `<details>` summarised as "Verifies N ids", open by default when wide and closed on a phone, its ids as chips grouped by kind; each chip behaves as in Q8. | |
| Q16 | `unittest` for `capture.py`'s changes (ranges, matched lines and bounds, unit-level and SPARK-proof classes, the reverse index, copied scenario files); `node --test` for pure JS (Play's gap shortening, timers, the `step=` hash). Layout is checked by hand at desktop and phone width. | No browser harness (Step scroll, Q4) |
| Q17 | ADR-0015 gets a second amendment (the SPARK-proof column and its boundary exception, the trace page); the rest lives here. GLOSSARY.md is unchanged: all of it is tooling. | |
| Q18 | Eight tickets, none too big for one agent; player tickets run one after another, since they share `player.html`. | Table below |
| Q19 | This session commits this record and the amendment on its own branch and opens their PR; the tickets come from the user's own `/to-tickets`. | |

## Draft tickets (for the ticketing session to take or change)

| # | Role | Ticket | Blocked by |
| :- | :- | :- | :- |
| 1 | controller (Ada) | Tag the 29 `Step` postcondition case labels in `road_controller.ads`, `river_controller.ads` and `span_controller.ads` with `Verifies:` and their ids; comments only, the proof unchanged (Q11). | — |
| 2 | test driver (Ada) | `capture.py`: expand `Verifies:` ranges (Q4); for each actual line, capture the matched expected line's narration, label, bound, measured time and gap flag (Q2); copy each scenario file, its expected log and TEST.md into `runs/src/` (Q10); tests; recapture. | — |
| 3 | test driver (Ada) | `capture.py`: classify tags as unit-level or precise (Q12); a "SPARK proof" kind for `Verifies:` in `ada/src/` (Q11); a reverse index of the scenario lines exercising each id (Q3); tests; recapture. | 1, 2 |
| 4 | test driver (Ada) | Player: row annotations, narration as the sentence, bounds and gap markers (Q2); `step=` in the hash (Q5); the three scenario buttons and the expected-log grammar (Q10). | 2 |
| 5 | test driver (Ada) | Player: id chips with a popover replacing the id panel (Q8); `Verifies:` in a `<details>` of grouped chips (Q15); precise locations first, unit-level folded, the SPARK-proof column (Q11, Q12). | 3, 4 |
| 6 | test driver (Ada) | `site/trace.html`: every id, its locations and the scenario lines exercising it, linked to the player's step and the drawer (Q3). | 3, 4 |
| 7 | test driver (Ada) | Player layout: two columns from about 1100 px (Q13), readable drawing labels (Q14), dark mode (Q8). | 5 |
| 8 | test driver (Ada) | Player playback: time-proportional Play with speeds and shortened gaps (Q6), running timers in the controller boxes (Q7), keys (Q8). | 7 |
