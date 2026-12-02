# Choose the implementation languages: Rust, Java and Ada/SPARK

- **Who:** Alef Keuffer, no implementation role: a process decision, recorded as docs (no scenarios, expected logs or code touched)
- **Tools:** Claude Code (Claude Opus 5.5), skills `mattpocock-skills:implement` and `mattpocock-skills:code-review`
- **Goal:** Issue #12: choose the implementation languages, with test framework and linter, and how the roles apply.
- **Context given:** the issue and its comment (Rust by Luís Arruda, #24), the grilling record (Q1, Q3, Q10), ADR-0005, AGENTS.md, the brief's language list, and the airlock's `pom.xml` and TEST.md.
- **Prompt (summary):** `/implement #12`. The agent asked the decisions back: Rust, Java and Ada/SPARK; the teachers approved Ada/SPARK; owners Luís Arruda (Rust), Diogo Ferreira (Java), Alef Keuffer (Ada/SPARK); each owner holds the controller and test driver roles of their implementation; SpotBugs for Java; Alire, AUnit and GNATprove for Ada/SPARK.
- **Outcome:** accepted; [ADR-0007](../docs/adr/0007-three-implementations-one-owner-each.md) names the folders (`rust/`, `java/`, `ada/`), owners, test commands and linters. AGENTS.md, "Roles and sessions", now has shared oracles and one owner per implementation, with no rotation, and names the folders; its forbidden constructs add Java's empty `catch` and Ada's `when others => null`, unchecked conversions and deallocations, and `pragma Suppress`. The grilling record's open item on the language is closed.
- **Copied:** nothing. The Java linter departs from the airlock, whose `pom.xml` has only `-Xlint:all -Werror`: the brief asks for SpotBugs or Error Prone.
