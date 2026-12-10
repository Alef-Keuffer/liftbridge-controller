# Showcase player: the Verifies list as grouped id chips in a details

- **Who:** Alef Keuffer; test driver role (Ada)
- **Tools:** T3 Code (Claude Code harness, Claude Opus 5.5); `mattpocock-skills:tdd`, `mattpocock-skills:code-review`
- **Goal:** #239, the run header's `Verifies:` list as a `<details>` of id chips grouped by kind (grilling Q15, with Q4's range tooltip, `docs/grilling/2026-12-10-player-traceability.md`)
- **Context given:** issue #239; AGENTS.md; the grilling record; `site/player.html`, `site/source-core.js`, `site/source-core.test.js`, `site/capture.py`'s `expand`; the captured `site/runs/s*.json`
- **Prompt (summary):** implement #239 as test driver, test first, run every test and the linter, review the diff since `t3-alef/implement-issue-240` and fix the findings, then open the stacked PR.
- **Outcome:** accepted. New pure `SourceCore.verifiesGroups(text, ids)`: groups capture's expanded `verifies_ids` by kind in SPEC.md's order (J, A, E, P, C, AS, X, T, D, then S and M), each id carrying the text of the range it came from ("P1 to P5") or null. Tests were written red first. In `player.html`, `#verifies` is a `<details>` summarised "Verifies N ids", where N is `verifies_ids.length`. It holds one row per kind of `idChip`s, the same chips as the line's, so they open the drawer and the popover. An id from a range has the range in its link's tooltip, and the list as written follows, since its notes ("T30 (in RiverHolds)") are not ids. It opens by default unless the page is at most 560 px wide, the site's phone breakpoint. Checked by hand in the browser: s1_main "Verifies 34 ids" and s7_two_boats "Verifies 36 ids", open at 1440 and 1536 px and closed at 390 px (iPhone 12 Pro), with no horizontal scroll. J2's link opened SPEC.md:40 in the drawer, and its ▾ opened the popover. The counts match `verifies_ids` for all 19 runs. TEST.md 3.2 names the new test. 44 node tests, plus the site, safetycheck, scenariocheck and finishsession unittest suites, pass; Ruff is clean. No Ada change. Nothing was copied from the airlock.
- **Where it was wrong:**
  - The first version expanded the ranges again in JavaScript, copying `capture.py`'s `ID` and `RANGE` regexes, where Q4 puts the expansion at capture.
  - It also set the range tooltip on the whole chip, so the tooltip showed over the popover inside it.
  - It added a second `560px` media block, and it labelled M ids "Machines".
  - Fixed: the page now groups `verifies_ids` and only looks up each range's text, the tooltip sits on the id's link, the media rule joined the existing block, and the label is "State machines".
  - One test expectation also miscounted the ids in its own example (4 for 5).
- **Caught by:** the `mattpocock-skills:code-review` standards and spec sub-agents; the miscount by the red run.
