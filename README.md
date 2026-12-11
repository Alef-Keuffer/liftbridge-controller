# liftbridge-controller
TACS 2026/27 · Group 3 — a lift bridge controller specified by us and built by AI agents, tested against simulated hardware.

## Implementations

### Ada/SPARK (`ada/`)

Requires Alire 2 (`alr` 2.1.1 with `gnat_native=16.1.0` and `gprbuild=26.0.1`) and Python 3.8+ on `PATH`.

```
cd ada
alr test                         # builds with warnings as errors, runs AUnit tests, proves with GNATprove, and runs scenariocheck
```

Use `alr -n -v test` for verbose non-interactive output (as run in CI). See [`TEST.md`](TEST.md) section 3.2 for details.

### Java (`java/`)

Requires Java 21 or later, Maven 3.9 or later, and Python 3.8+ as `python3` (or set `PYTHON`). Standard library and JUnit 5 only.

From the repository root:
```bash
# compiles with -Xlint:all -Werror, runs JUnit 5 + scenariocheck, then SpotBugs (Low)
mvn -f java/pom.xml verify 

# re-check existing actual logs
python3 scenariocheck/scenariocheck.py scenarios java/target/scenarios 

# Or from inside java/:
cd java
mvn verify
```

The actual logs go to `java/target/scenarios/`. See  [`java/README.md`](java/README.md) for the Java file map, and [`TEST.md`](TEST.md) section 3.2 for details.

### Rust (`rust/`)

Requires Rust stable 1.87 or later (CI pins 1.87.0), and Python 3.8+ as `python3` (or set `PYTHON`). Standard library only.

```
cd rust
cargo test && cargo clippy --all-targets -- -D warnings   # unit tests, every scenario, scenariocheck, then Clippy with warnings as errors: about a minute
```

The actual logs go to `rust/target/scenarios/`. See [`rust/README.md`](rust/README.md) for where things are, and [`TEST.md`](TEST.md) section 3.2 for details.

## Reference: the airlock

The teachers' worked example is a git submodule at `reference/airlock`, pinned at `51eb571`. `tracecheck/` at the root is copied unchanged from that commit.

```
git submodule update --init      # fetch the airlock at the pinned commit
cd reference/airlock/rust
cargo test                       # every scenario, about 30 s; needs Rust and Python 3.8+
```

The Java version runs the same way with `mvn test` in `reference/airlock/java`.

## The TLA+ model, without learning TLA+

`model/LiftBridge.tla` is checked by TLC in CI. The pictures of the three controllers are Figures 4 to 6 in `SPEC.md`. S1 is also played from its expected log at [site/s1.html](site/s1.html). [docs/tla-reading.md](docs/tla-reading.md) says how those pictures line up with the model, and how to read a TLC counterexample. [docs/tla-walkthrough.html](docs/tla-walkthrough.html) steps through an opening with the controller states and the TLA operator names.
