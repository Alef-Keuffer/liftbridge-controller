# Grilling record: the retrospective's readability

Held on 2026-12-10 in T3 Code (Claude Code harness, Claude Opus 5.5) by Alef Keuffer. It decides readability edits to `RETROSPECTIVE.md`, not anything about the bridge. Cite its questions as "Retrospective readability, Q1".

**Already settled.** Headings follow the brief; Diogo's and Luís's texts stay untouched (Retrospective proofread, Q4); the length is not trimmed (Retrospective proofread, Q7).

**Facts checked before deciding.**

- `SPEC.md` was linked about 12 times; some mentions of `scenarios/` and `.github/skills/` were not linked.
- `reference/airlock` is a submodule, so a relative link to it leads to a 404 on GitHub; the airlock's `.github/skills/` at `51eb571` holds `add-scenario`, `derive-expected-log` and `review-state-machine`.
- The Ada names in Alef's reflection exist: `ada/src/driver/log_writer.ads`, `ada/src/system/run_context.ads`, `ada/src/system/bridge.ads`, `ada/src/driver/bridge_main.adb`, `ada/src/driver/environment.ads`. D20 is in `SPEC.md`, section 3.5. The skills `grill-with-docs`, `to-spec`, `to-tickets`, `implement` and `code-review` are under `skills/engineering/` in `mattpocock/skills`.
- `agent-log/` had 176 entries before this session; the one added since the proofread (Java console visualizer) names Gemini 4 Carbon.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Form only: facts, numbers and decisions stay; teammates' sections untouched. | Exception: Q11 |
| Q2, Q8, Q10, Q12 | Every mention of a file, folder, ADR, spec id, skill or Ada name is linked: Ada names to their spec files, D20 to `SPEC.md#35-summary-of-design-decisions`, `TEST.md` section 3.4 to its anchor, skills to `mattpocock/skills/tree/main/skills/engineering/<name>`, `actions/cache` to its repository. Plain descriptions stay unlinked. | Rejected: first mention per section |
| Q3 | "The process that worked" becomes a lead sentence, a 5-step numbered list, and the closing sentence. | |
| Q4 | "Agents' mistakes" becomes five bullets, one mistake each. | |
| Q5, Q9 | Sentences with many numbers are split only at an existing clause boundary, adding at most a subject or connective; one measurement (wall and CPU time) stays in one sentence. | |
| Q6 | No TL;DR. | |
| Q7 | The edits are made in this session, in one pull request. | Prose, not source |
| Q11 | `reference/airlock` and `.github/skills/` link to the airlock on GitHub at `51eb571`. | The relative link was broken |

Applied under Q1 without a question of its own: the four open tickets and the three overhead examples became lists, and a few long sentences in the shared section were split the same way as Q5. The entry counts were updated to include this session and the Java console visualizer entry (Retrospective proofread, Q2).

No ADR (easy to reverse), no glossary change.
