# Grilling record: the retrospective's shared section

Held on 2026-12-10 in T3 Code (Claude Code harness, Claude Opus 5.5) by Alef Keuffer. It decides the wording of the shared section of `RETROSPECTIVE.md` (everything before "Personal reflections") and the links in Alef's reflection, not anything about the bridge. Cite its questions as "Retrospective shared section, Q1".

**The problem.** Does the shared section make sense against what the repository shows?

**Facts checked before deciding.**

- Nothing ever ran in real time. The Rust skeleton (#25, 2026-12-02) already ran at `speed = 10`, the reference in `TEST.md`, section 3.4. The suites were slow because they ran at 10, one scenario at a time: Ada about 8 minutes (#160), Rust 484 s. Ada (#160, PR #162) and Rust (#206, PR #207) moved to `speed = 20` with 4 runs in parallel; Rust went to 63 s.
- The Rust skeleton (2026-12-02) came before the pre-freeze pass (2026-12-06) and the last state-machine alignment of `SPEC.md` (#136, 2026-12-07), so the documents were not frozen before the implementations started.
- The real-time item appeared twice, and was the only entry under "Agent's mistakes".
- The deepest PR stack was 12 (Ada, #152 to #163); others reached 9.
- Diogo Ferreira wrote the "Token limits", "Keep PR stacks shorter", "Matching models" and "Human decisions" bullets (99168af).
- No entry or ADR measured whether models were matched to tasks. The `Tools` lines show 110 entries on Claude Opus 5.5 and 60 on Gemini 4 Neon, split by member and by period.
- ADR-0007 gives the reason for three implementations: one owner each, in a language they write.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | The speed item says the suites ran at the reference `speed = 10`, one scenario at a time, until Ada and Rust moved to 20 with 4 runs in parallel. It stays only under "What didn't work well". | Java left out: no record |
| Q2 | "Documentation first" says the documents came first and the TLA+ gate froze the state machines while the implementations were under way. | Matches Alef's reflection |
| Q3, Q9 | "Agent's mistakes" lists real mistakes in one line each, with how each was caught, and links to the subsection of Alef's reflection that tells it, without retelling it. | |
| Q4 | The skills bullet says it departs from the airlock's `.github/skills/`. The models bullet states only what the log shows. | |
| Q5 | The token claim reads as an impression ("in our experience"). | No data |
| Q7 | "Keep PR stacks shorter" is replaced by a trade-off under "What worked well": deep stacks of small PRs, each reviewable by one agent session, at the cost of rebasing. | Alef disagrees with the original; Diogo reviews it in the PR |
| Q6 | The intro gives ADR-0007's reason; cross-checking the specification is a side effect. | |
| Q8 | "Human decisions": the agent proposed, a human chose, recorded in `docs/grilling/` and `docs/adr/`. "Every" dropped. | |
| Q10 | PRs and issues link to GitHub, files and ADRs link relatively, across the shared section and Alef's reflection. Diogo's and Luis's reflections are untouched. | |
| Q11 | The edit is made in this session, in one PR with Diogo and artmear as reviewers; no ticket. | Prose, not source |

No ADR (easy to reverse), no glossary change.
