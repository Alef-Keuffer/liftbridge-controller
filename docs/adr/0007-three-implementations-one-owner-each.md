# Three implementations, in Rust, Java and Ada/SPARK, one owner each

Each student implements the controller in a language of their own, against the same SPEC.md, TEST.md, scenarios and expected logs. Each implementation has its own folder at the root, as the airlock has `rust/` and `java/`:

| Folder | Language | Owner | Test framework | Linter |
|---|---|---|---|---|
| `rust/` | Rust (stable) | Luís Arruda | cargo test | Clippy |
| `java/` | Java 21 | Diogo Ferreira | JUnit 5 | `javac -Xlint:all -Werror`, as in the airlock, and SpotBugs |
| `ada/` | Ada 2022 with SPARK, built with Alire and GNAT | Alef Keuffer | AUnit | GNAT warnings as errors; GNATprove proves the decision functions |

TEST.md, section 3.2, gives each one's single command. Rust and Java are on the brief's list, with the tools it names. The Java linter adds SpotBugs because the airlock's `-Xlint:all -Werror` alone is neither of the two the brief allows, and SpotBugs runs in Maven's `verify` phase, so Java's single command is `mvn verify`, not `mvn test`. Ada/SPARK is not on the list, and the teachers approved it. Its decision functions have no I/O, threads or clock (D5), so they fit SPARK, and GNATprove can prove them free of run-time errors; the threads, queues and fake hardware stay in full Ada. AUnit is the test framework and GNATprove a tool, not a library; any library still needs the teachers' approval.

The owner of an implementation holds its controller and test driver roles. The oracles (SPEC.md, TEST.md, `scenarios/` and the expected logs) are shared by every member: anyone may write them, in an oracle session, and a member other than the author approves them in the pull request's review. The roles rotate once, by phase: every member worked as an oracle in the documentation phase (weeks 1 to 3), and then works as controller and test driver of their own implementation.

Independence comes from sessions, not people: each agent session serves one role and names it in its log entry, oracle sessions never see code, and no session writes both an implementation's controller and its tests. The expected logs are the oracle, written before the code and reviewed by another member, so the controller and the test driver of one implementation are checked against a reference neither of them wrote alone.

We rejected keeping one owner per role across every implementation, rotating once when the main scenario passes (grilling record, Q3): with three languages and three students, a role owner would work in a language they do not write, while an owner per implementation answers for all of it. We also rejected swapping test drivers between implementations when the main scenario passes: it would cost each member a second language. We also rejected enforcing roles via a parent Claude Code session spawning fenced subagents with a `PreToolUse` hook (issue #39, [grilling record](../grilling/2026-12-02-role-fencing.md)): hard isolation is not possible in a shared repo where both sides compile and run the same code, the hook only covers Claude Code across a multi-tool team, and one session per ticket with each implementation's `<lang>/AGENTS.md` and PR review gives the same practical guardrail without parent-policing machinery. Three implementations running the same expected logs and the same safety checker (ADR-0005) also test the specification more than one does.
