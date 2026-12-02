# Fix the wording of a give-up whose boat still passes

- **Who:** Luís Arruda, controller role (a wording fix to SPEC.md and GLOSSARY.md, for the oracles' owner to approve; no code exists, none was opened)
- **Tools:** Claude Code (Claude Opus 5.5), no skill
- **Goal:** Make E1, D16 and the glossary's **Opening** and **Give-up time** say what M2 already specifies: after a give-up, a boat that was passing the boat signal as it turned red still passes (T19).
- **Context given:** the repository as left by PR #21 (SPEC.md, GLOSSARY.md, TEST.md, the scenarios, both grilling records), in the same session that updated the week 3 agent log.
- **Prompt (summary):** explain E1; then write how it should read, and open a pull request with that wording.
- **Outcome:** accepted, pending the oracles' owner's approval in the pull request. [SPEC.md](../SPEC.md): E1 and D16 now separate the give-up's two outcomes: no boat enters during the channel clearance time (T20; P7, P6), and the opening ends with no boat passing; or a boat that was passing the signal as it turned red enters then and passes as in J2 (T19, then T12; P2, P5). [GLOSSARY.md](../GLOSSARY.md): **Opening** ("the boat passes, unless the give-up time ends before it reaches the boat signal") and **Give-up time** say the same. Wording only: no property, transition, scenario or expected log changed. The phrase "the opening ends with no boat passing" stays where it describes a T20 case only: TEST.md's S2 and S8 rows, and the comment of S3's second alternative. The grilling records and earlier agent-log entries are history and were left unchanged.
- **Where it was wrong:** the earlier wording, from the agent sessions of #8 and #19, said that every give-up ends with no boat passing, which contradicted E1's own previous sentence, T19, S4 and S3's third and fourth alternatives.
- **Caught by:** this session, while explaining E1 at the student's request; the student then asked for the fix.
- **Harness fix:** none.
