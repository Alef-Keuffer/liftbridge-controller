# liftbridge-controller
TACS 2026/27 · Group 3 — a lift bridge controller specified by us and built by AI agents, tested against simulated hardware.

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
