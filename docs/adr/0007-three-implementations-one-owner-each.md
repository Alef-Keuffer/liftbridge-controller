# Three implementations, in Rust, Java and Ada/SPARK, one owner each

Each student implements the controller in a language of their own, against the same SPEC.md, TEST.md, scenarios and expected logs. Each implementation has its own folder at the root, as the airlock has `rust/` and `java/`:

| Folder | Language | Owner | Test framework, one command | Linter, no warnings |
|---|---|---|---|---|
| `rust/` | Rust (stable) | Luís Arruda | `cargo test` | `cargo clippy --all-targets -- -D warnings` |
| `java/` | Java 21 | Diogo Ferreira | JUnit 5, `mvn verify` (the tests, then SpotBugs) | `javac -Xlint:all -Werror`, as in the airlock, and SpotBugs, which fails the build on any finding |
| `ada/` | Ada 2022 with SPARK, built with Alire and GNAT | Alef Keuffer | AUnit, `alr test` | GNAT warnings as errors (`-gnatwa -gnatwe`), and GNATprove on the decision functions, written in SPARK |

Rust and Java are on the brief's list, with the tools it names; the Java linter is SpotBugs, because the airlock's `-Xlint:all -Werror` alone is not one of the two the brief allows. Ada/SPARK is not on the list, and the teachers approved it. Its decision functions have no I/O, threads or clock (D5), so they fit SPARK, and GNATprove can prove them free of run-time errors; the threads, queues and fake hardware stay in full Ada. AUnit and GNATprove are the test framework and the linter; any other library still needs the teachers' approval.

The owner of an implementation holds both its controller and its test driver roles. The oracles (SPEC.md, TEST.md, `scenarios/` and the expected logs) stay shared, with one owner, and an implementation's owner proposes changes to them but does not make them. Each agent session still serves one role, so a session never writes an implementation's controller and its tests together, and oracle sessions still never see code. Owners no longer rotate when the main scenario passes: each owner keeps one implementation from its first scenario to its last.

We rejected keeping one owner per role across every implementation, rotating once (grilling record, Q3): with three languages and three students, a role owner would work in a language they do not write, and an owner per implementation answers for all of it. Three implementations running the same expected logs and the same safety checker (ADR-0005) also test the specification more than one does.
