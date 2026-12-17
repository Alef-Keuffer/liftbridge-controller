# liftbridge-controller

TACS 2026/27 · Group 3. A lift bridge controller: one specification, three implementations built by AI agents, each tested against simulated hardware.

[![The report's Overview: S1, a car then a boat, replayed from Ada/SPARK's captured log beside each language's scenario results](docs/readme/overview.png)](https://alef-keuffer.github.io/liftbridge-controller/)

Cars need the span down; boats need it raised. In each implementation, three controllers (road, river and span) coordinate by message, and the span controller owns the span. We wrote the specification, the test plan and the expected logs; agents built the controller in Rust, Java 21 and Ada/SPARK against them. Each actual log is checked against its expected log by `tracecheck` and against the safety properties by `safetycheck`. A TLA+ model checks the state machines.

**Read the report:** <https://alef-keuffer.github.io/liftbridge-controller/>. The website is the interactive report: it replays the captured runs, walks through the specification and verification, and gives the process account with links to the original evidence. The [Classic site](https://alef-keuffer.github.io/liftbridge-controller/classic/) keeps its earlier addresses.

[`SPEC.md`](SPEC.md) is authoritative for the bridge's behaviour, and [`TEST.md`](TEST.md) for how it is verified. Where this README or the site differs from them, they win.

## Results

From the capture of 2026-12-11 at commit [`66a6c80`](https://github.com/Alef-Keuffer/liftbridge-controller/commit/66a6c80c9ef1fcd2043d3103434eb1a8ab281a86) ([`site/runs/summary.json`](site/runs/summary.json)):

| Implementation | Scenarios passed (`tracecheck`, `safetycheck`) | Captured runs | One command also runs |
| :- | :-: | :-: | :- |
| Ada/SPARK | 19/19, 19/19 | 28 | AUnit, GNAT warnings as errors, GNATprove on every SPARK unit |
| Java | 19/19, 19/19 | 28 | JUnit 5, compiler warnings as errors, SpotBugs |
| Rust | 19/19, 19/19 | 28 | every test, Clippy with warnings as errors |

The TLA+ model ([`model/`](model/)) passed TLC on 2026-12-10 at commit [`7f9ac7f`](https://github.com/Alef-Keuffer/liftbridge-controller/commit/7f9ac7fba8045cb3cf02417a1dc7c85ddd926f7e) ([`site/runs/model.json`](site/runs/model.json)), with 14 invariants and 4 properties over 3442 distinct states. The scenario S3 runs 10 times, since its outcome depends on the threads' schedule.

## Team

The three of us wrote the shared specification, test plan, glossary, scenarios and expected logs together. Then each of us owned one implementation, as its controller and test driver roles ([ADR-0007](docs/adr/0007-three-implementations-one-owner-each.md)):

| Student | Implementation |
| :- | :- |
| Alef Keuffer | Ada/SPARK ([`ada/`](ada/)) |
| Diogo Ferreira | Java 21 ([`java/`](java/)) |
| Luís Arruda | Rust ([`rust/`](rust/)) |

The three implementations are presented equally. If assessment requires one implementation, the group designates Ada/SPARK.

## Deliverables

| Deliverable | In the repository | On the site |
| :- | :- | :- |
| Requirements and design | [`SPEC.md`](SPEC.md), [`GLOSSARY.md`](GLOSSARY.md), [decisions](docs/adr/) | [Specification](https://alef-keuffer.github.io/liftbridge-controller/specification/) |
| Test plan | [`TEST.md`](TEST.md), [`scenarios/`](scenarios/) | [Verification](https://alef-keuffer.github.io/liftbridge-controller/verification/) |
| Code and tests | [`ada/`](ada/), [`java/`](java/), [`rust/`](rust/), and the shared checkers [`tracecheck/`](tracecheck/), [`safetycheck/`](safetycheck/), [`scenariocheck/`](scenariocheck/) | [Simulation](https://alef-keuffer.github.io/liftbridge-controller/simulation/), [Traceability](https://alef-keuffer.github.io/liftbridge-controller/traceability/) |
| Formal model | [`model/LiftBridge.tla`](model/LiftBridge.tla) | [The model](https://alef-keuffer.github.io/liftbridge-controller/verification/model.html) |
| Agent context and logs | [`AGENTS.md`](AGENTS.md), [`AGENT_LOG.md`](AGENT_LOG.md), [`agent-log/`](agent-log/) | [Process](https://alef-keuffer.github.io/liftbridge-controller/process/) |
| Retrospective | [`RETROSPECTIVE.md`](RETROSPECTIVE.md) | [Retrospectives](https://alef-keuffer.github.io/liftbridge-controller/process/retrospectives/) |
| Demonstration | | [Demonstration](https://alef-keuffer.github.io/liftbridge-controller/demonstration/) |

## Run the checks

Run every command from the repository root. Each implementation's one command builds it, runs its unit tests and every scenario, and checks each actual log with [`scenariocheck/`](scenariocheck/) ([`TEST.md`](TEST.md), section 3.2). Every one needs Python 3.8 or later as `python3`; Java and Rust also accept it from `PYTHON`.

### Ada/SPARK (`ada/`)

Requires Alire 2 (`alr` 2.1.1 with `gnat_native=16.1.0` and `gprbuild=26.0.1`).

```sh
cd ada && alr test    # warnings as errors, AUnit, every scenario, GNATprove, scenariocheck
```

Use `alr -n -v test` for verbose non-interactive output, as CI runs it.

### Java (`java/`)

Requires Java 21 or later and Maven 3.9 or later. Standard library and JUnit 5 only.

```sh
mvn -f java/pom.xml verify    # -Xlint:all -Werror, JUnit 5, every scenario, scenariocheck, SpotBugs (Low)
```

The actual logs go to `java/target/scenarios/`; [`java/README.md`](java/README.md) maps the files.

### Rust (`rust/`)

Requires Rust stable 1.87 or later (CI pins 1.87.0). Standard library only.

```sh
cd rust && cargo test && cargo clippy --all-targets -- -D warnings    # about a minute
```

The actual logs go to `rust/target/scenarios/`; [`rust/README.md`](rust/README.md) says where things are.

### Shared folders and the report

`./check` runs the linters and every test of the shared folders; it needs `ruff` 0.8.6 or `pipx`, Node and Chrome. To read the report offline, with Python 3 and Git:

```sh
out=$(mktemp -d)
python3 showcase/build/offline.py "$out" --process origin/main
python3 -m http.server 8293 --bind 127.0.0.1 --directory "$out"
```

Then open <http://127.0.0.1:8293/>. [`showcase/build/README.md`](showcase/build/README.md) has the details.

## Reference: the airlock

The teachers' worked example is a git submodule at `reference/airlock`, pinned at `51eb571`. `tracecheck/` at the root is copied unchanged from that commit.

```sh
git submodule update --init      # fetch the airlock at the pinned commit
cd reference/airlock/rust
cargo test                       # every scenario, about 30 s; needs Rust and Python 3.8+
```

The Java version runs the same way with `mvn test` in `reference/airlock/java`.
