# Agent log

The weekly overview of the agent work. The entries themselves, one per session, are in [`agent-log/`](agent-log/). Each week, run the prompt below, then edit its draft: it is a draft, and a person answers for what stays.

## Coalescing prompt

> Read every file in `agent-log/` dated in week N of the assignment (week 1 is 2026-11-12 to 11-18, Thursday to Wednesday, UTC; week 4 ends 2026-12-09) and draft that week's section of `AGENT_LOG.md`. Write one table row per entry: date, who, tool and model, skills by full name (`plugin:skill`), goal, outcome (accepted, corrected or rejected), and a link to the entry. Under the table, in at most five sentences, say what the agents got wrong that week, how it was caught, and what changed in the harness. Then add every corrected or rejected entry of the week to its student's list under "Corrected and rejected, by student", one line each with a link. Copy facts from the entries only; do not add any, and do not quote transcripts.

## Weeks 1 and 2 (2026-11-12 → 11-25)

No entries: the grilling session ran through both weeks and ended in week 3, where its entry is.

## Week 3 (2026-11-26 → 12-02)

| Date | Who | Tool and model | Skill | Goal | Outcome | Entry |
| :- | :- | :- | :- | :- | :- | :- |
| 11-12 → 11-26 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:grill-with-docs` | Initial decisions: glossary, ADRs 0001–0005, grilling record | accepted | [entry](agent-log/2026-11-26-1138Z-initial-decisions-recorded.md) |
| 11-26 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:to-tickets` | Tickets #3–#12 from the grilling record | corrected | [entry](agent-log/2026-11-26-1152Z-tickets-created.md) |
| 11-26 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement` | #3: install the airlock reference | accepted | [entry](agent-log/2026-11-26-1158Z-airlock-installed.md) |
| 11-26 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #4: AGENTS.md and this log | accepted | [entry](agent-log/2026-11-26-1210Z-agents-md-and-log.md) |
| 11-26 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #5: SPEC and TEST frame | accepted | [entry](agent-log/2026-11-26-1915Z-spec-and-test-frame.md) |
| 11-30 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #6: spec slice, one opening | accepted | [entry](agent-log/2026-11-30-1737Z-spec-slice-one-opening.md) |
| 11-30 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #7: oracle, main scenario S1 and its expected log | accepted | [entry](agent-log/2026-11-30-1757Z-oracle-s1-main-scenario.md) |
| 11-30 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review`, `mattpocock-skills:grill-with-docs` (with `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`) | #8: spec slice, boat give-up and the race scenario | corrected | [entry](agent-log/2026-11-30-1830Z-spec-slice-boat-give-up.md) |
| 11-30 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #19: rework the give-up for an approach sensor that reports occupancy | accepted | [entry](agent-log/2026-11-30-1910Z-approach-occupancy-rework.md) |
| 12-01 | Alef Keuffer | Claude Code, Opus 5.5 | `mattpocock-skills:implement`, `mattpocock-skills:code-review` | #9: spec slice, contention, road priority and clearance | accepted | [entry](agent-log/2026-12-01-1111Z-spec-slice-contention.md) |
| 12-02 | Luís Arruda | Claude Code, Opus 5.5 | none | Bring this week's overview up to date | accepted | [entry](agent-log/2026-12-02-0803Z-agent-log-week-3.md) |

The ticket draft sliced the spec by document section, kept the S1 expected log inside a spec slice, and had a ticket for work already done; the human's review caught all three before the tickets were created. The #8 draft left a boat that stayed at the approach after the give-up time never served, which the owner's question caught and a grilling turned into ADR-0006 and the rework in #19. In the spec slices and scenarios, the `mattpocock-skills:code-review` sub-agents caught incomplete `Verifies:` lines and id lists, a time bound between two events both timed by the test driver (S2), a transition covered only in a window of a few milliseconds (T19, now covered every time by S4), and an S8 that no implementation resetting `waiting` would fail. In #7, #19 and #9 a review sub-agent derived the expected logs on its own from SPEC.md and TEST.md and found them identical. No harness fix was made this week.

## Corrected and rejected, by student

The brief asks for at least two per student.

### Alef Keuffer

- 2026-11-26, corrected: [ticket slicing](agent-log/2026-11-26-1152Z-tickets-created.md)
- 2026-11-30, corrected: [boat give-up](agent-log/2026-11-30-1830Z-spec-slice-boat-give-up.md)

### Luís Arruda

None yet.

### Diogo Ferreira

None yet.
