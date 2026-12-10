# Grilling record: the site, designed for the people who grade it

Held on 2026-12-10 in T3 Code (Claude Code harness, Claude Opus 5.5) by Alef Keuffer. It extends the showcase of [ADR-0015](../adr/0015-showcase-replays-captured-runs.md) and the [player traceability record](2026-12-10-player-traceability.md); it changes no state machine, property or scenario. Cite its questions as "Site for grading, Q1". The decisions that cross ADR-0015's boundary are recorded as its third amendment.

**The problem.** The user asked to improve the player's design, then set the goal: the GitHub Pages site should let the teachers understand the project easily, so that it earns the best grade it can. The site shows one implementation (Ada), one page at a time, with no path from the assignment's criteria to the evidence.

**Facts checked before deciding.**

- `docs/assignment/brief.md`, section 9, weighs the grade: requirements specification 10%, design specification 10%, test specification 10%, working solution "consistent with specs, passing the tests" 20%, agent context files and logs 10%, retrospective 15%, oral discussion and weekly progress 25%. Section 6 says the tests are good enough when the scenarios cover every journey, flow, state and transition, every property is challenged and checked from the log, concurrent outcomes get several runs, and each state machine's code is reviewed against its diagram. The demonstration and oral discussion are in the last week.
- The deployed player at 1536×960 (an incognito tab, `s7_two_boats`, step 12): the run header is 430 px tall, 268 px of it the open "Verifies 36 ids" list; the controls start at y = 1208 and the controller boxes at y = 903, both below the fold. At 390×844 the drawing starts at y = 969, is 169 px tall, and the controls start at y = 1326.
- In 309 of the 880 matched lines of the first run of each scenario, the sentence under the scene is a bare id or constant ("T15", "BARRIER_TIME"): the expected line's comment carries no narration.
- The seven state chips under the drawing repeat what the drawing shows at every width. The drawing is a top view, yet a raised span slides 74 px north along the channel.
- Each log row takes two lines (the row and its expected-line annotation), so about 15 of `s7_two_boats`'s 70 rows fit in the log.
- The drawer reopens from localStorage on load, which narrows the page to one column on a first visit; `?run=S1` shows "no captured run for S1" beside a picker that says `s1_main`.
- Java and Rust write the same actual-log format (`  # <ms> ms`, `java/src/test/java/liftbridge/ScenarioRunner.java:446`) to `java/target/scenarios/` and `rust/target/scenarios/`; CI is green for all three on `main`. `Implements:` tags: Ada 163, Java 70, Rust 49. `site/capture.py` reads only `ada/target/scenarios/`.
- SPEC.md's three state machines (M1–M3, from line 337) are Mermaid `stateDiagram-v2`; each edge's label starts with its `Tn`, and internal transitions (T1, T2, T22, T23, T31, …) are text inside their state's box. The player never shows them.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | The site serves the teachers both while grading on their own and in the demonstration and oral discussion, which we drive; the demonstration comes first. | |
| Q2 | The whole Pages site is in scope, not only the player. | |
| Q3 | The player shows the acting controller's state machine, drawn from SPEC.md's own Mermaid diagram, with the current transition highlighted. | Specification, running code and log line on one screen |
| Q4, Q6 | The site compares the three implementations: their behaviour side by side, their code per transition, and a summary table. | "One specification, three implementations" is the assignment's premise made visible |
| Q5 | The process (agent log, retrospective) is linked on GitHub, not rendered. | |
| Q7 | One capture at one commit SHA: the Ada owner runs `alr test`, `mvn verify` and `cargo test` locally, then `capture.py` for all three. No file in `java/` or `rust/` changes; their owners review the PR. | |
| Q8 | `ids.json` also indexes the `Implements:` and `Verifies:` tags of `java/` and `rust/`; an id's popover lists its locations per language, Ada's SPARK-proof column kept. | |
| Q9 | The landing page becomes a guided path in the brief's order: problem, requirements, design, tests, working solution, verification (TLA+, SPARK), process (agent log, retrospective). Each stop: two sentences, one headline fact from captured data, links to its evidence. No rubric weights on the page. | |
| Q10 | The trace page and the landing page show coverage counts per id kind ("Transitions: 35 of 35 exercised by a scenario line"), from the captured reverse index; an id with none stays listed. | Revises Player traceability, Q3: a count is a fact, not a verdict |
| Q11 | On a line that carries `Tn`, the diagram highlights `Tn`'s edge, or its state's box for an internal transition. Between such lines, the target state of that controller's last `Tn` stays lit. | A display rule read from SPEC.md's edge; the player still never decides (Showcase, Q6) |
| Q12 | A narration that is only ids or a constant counts as none: the sentence falls back to the generated one ("Span controller receives Raised."), the ids still shown as chips. | |
| Q13 | The player no longer reopens the drawer from localStorage; it opens only when the hash names `src=`. | Changes Source panel's persistence, for the player only |
| Q14 | An unknown `run=` shows a message, with no scenario selected in the picker. | |
| Q15 | Behaviour side by side on a new page, `compare.html?run=<scenario>`: three log columns lined up by the expected line `tracecheck.align` matched, each column linking to the player for that language. Code per transition on `trace.html`: each id's row opens the Ada, Java and Rust locations side by side in the drawer. The summary table on the landing page. The player stays one run of one language, with an implementation picker and a "Compare languages" link. | Three logs and diagrams on one screen do not read on a projector |
| Q16 | The three controller boxes become one panel with tabs Road, Span and River; each shows its diagram (Q11), its running timer and its current message. The tab follows the acting controller; a click pins it until unpinned. | |
| Q17 | Targets in order: a 1366×768 projector, 1920×1080, a phone. Wide: a one-line header; on the left the sentence, id chips and drawing; on the right the controller panel above the log, which fills the height; the controls in a bar stuck to the bottom of the window. Phone: header, sentence, drawing, controller panel, log, the same bottom bar. | Drawing, diagram, current line and controls without scrolling |
| Q18 | "Verifies N ids" starts closed at every width; the verdicts, commit, implementation picker and three file buttons share one row. | |
| Q19 | The state chips show only below 500 px, where the drawing drops its labels; the Alarm shows inside the drawing at every width. | |
| Q20 | A raised span lifts in place: slightly larger, with a shadow, the road under it cut, labelled "raised". It no longer slides along the channel. | |
| Q21 | Only the current log row shows its full expected-line annotation; the others show a short marker in line: the label, the bound with its ✓, or "gap". | |
| Q22 | The TLA+ trace mode gets the same layout; its controller tabs show the model's variables, highlighted by the action's `T<n>_` name. | |
| Q23 | The summary table, one row per language: scenarios passing tracecheck and safetycheck; the one command and what it checks (SPARK proof, SpotBugs, Clippy `-D warnings`); decision-function lines (non-blank, non-comment lines of the three controllers); `Implements:` and `Verifies:` tag counts. All from the capture at one SHA. | Run time left out: it depends on the machine |
| Q24 | The landing page opens with the drawing playing S1 by itself at 16×, looping, with a link to the player; still under `prefers-reduced-motion`. | |
| Q25 | Eight tickets, in the order below, each for one agent session and each shipping something showable. | |
| Q26 | This record and ADR-0015's third amendment; GLOSSARY.md is unchanged, since all of it is tooling. Every ticket is test-driver work of the Ada owner and touches no file in `ada/src/`, `java/` or `rust/`. The tickets come from the user's own `/to-tickets`. | |

## Draft tickets (for the ticketing session to take or change)

| # | Role | Ticket | Blocked by |
| :- | :- | :- | :- |
| 1 | test driver (Ada) | Player fixes: sentence fallback (Q12), no drawer restore on load (Q13), unknown `run=` (Q14), "Verifies" closed and the header on one row (Q18). | — |
| 2 | test driver (Ada) | Player layout: bottom control bar and the two columns for 1366×768 (Q17), chips below 500 px and the Alarm in the drawing (Q19), the span lifting in place (Q20), one-line log rows (Q21). | 1 |
| 3 | test driver (Ada) | Controller panel: tabs with SPEC.md's diagrams, the `Tn` highlight and the last target state lit, timer and message, follow and pin (Q11, Q16); the same in model mode (Q22). | 2 |
| 4 | test driver (Ada) | `capture.py` for Java and Rust at one SHA, per-language ids in `ids.json` and the drawer's copies, the summary table's numbers (Q7, Q8, Q23); tests; recapture. | — |
| 5 | test driver (Ada) | Player: implementation picker and the "Compare languages" link (Q15). | 3, 4 |
| 6 | test driver (Ada) | `site/compare.html`: three logs lined up by expected line, linked to the player (Q6, Q15). | 4 |
| 7 | test driver (Ada) | `trace.html`: code per transition in Ada, Java and Rust side by side, and coverage counts per id kind (Q6, Q10, Q15). | 4 |
| 8 | test driver (Ada) | Landing page: the guided path (Q9), the summary table (Q23), coverage counts (Q10) and the S1 opener (Q24). | 4 |
