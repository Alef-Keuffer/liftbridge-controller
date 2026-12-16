# Grader experience tickets

- **Who:** Alef Keuffer, test driver (Ada/SPARK showcase)
- **Tools:** T3 Code; Codex GPT-6.3-astra until its usage limit, then Claude Code Opus 5.5; skill `to-tickets` from `~/.agents/skills/`
- **Goal:** Turn the [grader experience record](../docs/grilling/2026-12-16-grader-experience.md) into tickets with dependencies and a recommended order.
- **Context given:** The grilling record and its handoff, ADR-0015, ADR-0016, SPEC.md, TEST.md, the S5 and S3 expected logs, the BrokenBarriers trace and the capture summary.
- **Prompt (summary):** Cover all 61 decisions in tickets, set native GitHub blockers and an implementation order, and check coverage before finishing. Create tickets only.
- **Outcome:** Accepted after one split: Alef asked for larger tickets to be split, and approved 34 tickets, [#291](https://github.com/Alef-Keuffer/liftbridge-controller/issues/291)–[#324](https://github.com/Alef-Keuffer/liftbridge-controller/issues/324). They are numbered in recommended order, labelled `ready-for-agent`, assigned to Alef and linked by GitHub blockers. Every decision from Q1 to Q55, including Q29a, Q31a, Q32a, Q47a, Q47b and Q52a, is cited by at least one ticket. The handoff stages map to the tickets. No code changed. No airlock material copied.
- **Where it was wrong:** The Codex session hit its usage limit after #317, because each issue and blocker used separate model turns. When the session resumed, a zsh loop did not split its list of blockers. It added blockers on unrelated issues #29 and #31, and a network timeout dropped #318's blocker on #316.
- **Caught by:** Reading back every ticket's blockers and the decision IDs it cites. The wrong blockers were removed and the missing one added.
- **Harness fix:** None. Next time, publish from one idempotent script with ids fetched once, so that a stopped run can simply be run again.
