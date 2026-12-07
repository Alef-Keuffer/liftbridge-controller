# ADR-0014: the Ada implementation is SPARK throughout

- **Who:** Alef Keuffer, owner of `ada/` (controller and test driver roles), in a design session: no code, and no edit to SPEC.md, TEST.md or `scenarios/`
- **Tools:** T3 Code with the Claude Code harness, Claude Opus 5.5; skills `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling`; a research subagent, a property-classification subagent, and a delegated throwaway program (Alire, GNAT, GNATprove, SPARKlib, AUnit on macOS arm64, outside the repo)
- **Goal:** split the Ada/SPARK work into agent-sized tickets, then decide how much of `ada/` GNATprove proves
- **Context given:** AGENTS.md, ADR-0007, SPEC.md sections 2.2 and 3.4, TEST.md, `model/LiftBridge.tla`, the Rust tickets `#24`–`#32`
- **Prompt (summary):** propose a ticket split for the Ada/SPARK implementation; then, through a grilling session, make it prove as much as it can, with SPARK everywhere
- **Outcome:** accepted. [ADR-0014](../docs/adr/0014-ada-implementation-is-spark-throughout.md); ADR-0007's Ada row and sentence amended; AGENTS.md's library rule now asks for an ADR instead of the teachers' approval (teammates to approve in review); [grilling record](../docs/grilling/2026-12-06-ada-spark-throughout.md) with Q1–Q16 and a draft of 13 tickets for `/to-tickets`
- **Where it was wrong:** the first ticket split stopped at silver proof of the decision functions; the research pass said Alire has no `alr gnatprove` subcommand; the first answer to `stop()` reinterpreted SPEC.md's "join" in an ADR, which would leave code and specification disagreeing
- **Caught by:** the owner's questions (proof coverage, "would it make more sense to change the spec?"), and the throwaway program's real run for `alr gnatprove`
- **Harness fix:** none
