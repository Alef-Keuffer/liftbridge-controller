# Align TLA+ boat action names with PR #95 (`BoatPass`, `BoatLeave`)

- **Who:** Alef Keuffer, oracles (documentation phase)
- **Tools:** T3 Code with Antigravity (Gemini 4 Neon, Medium); no skills invoked
- **Goal:** Assess the impact of merged PR #95 (`SPEC.md` and `TEST.md` atomic `Pass`/`TurnBack` and hardware–test-driver sync) on PR #94 (`#92`), and align `model/LiftBridge.tla` environment action naming 1:1 with `SPEC.md` section 3.1.
- **Context given:** PR #95 (`5da2b16`), PR #94 (`f94ba19`), `model/LiftBridge.tla`, `.github/workflows/ci.yml`, `AGENTS.md`.
- **Prompt (summary):** Check how PR #95 merging into `main` impacts PR #94, then apply 1:1 naming in `model/LiftBridge.tla` for the updated hardware messages.
- **Outcome:** Confirmed PR #95 has no breaking impact on PR #94 (the TLA+ model already matched the atomic `Enter`/`Pass`/`TurnBack` semantics, and losing `Enter`/`Pass` → `Stopped` replies are stutter steps from the controllers' perspective). Renamed `BoatEnterChannel` → `BoatPass` and `BoatLeaveChannel` → `BoatLeave` in [model/LiftBridge.tla](../model/LiftBridge.tla) and updated the comments on `CarEnter`, `BoatTurnBack`, and `BoatPass` to match `SPEC.md` section 3.1 (`AS1`, `AS2`, `D17`). Verified with TLC (`v1.7.4`, Java 17: 23,450 states generated, 5,400 distinct states, depth 45, 0 errors), `python3 -m py_compile tracecheck/tracecheck.py`, `python3 -m unittest discover safetycheck` (39 tests), `python3 -m unittest discover scenariocheck` (13 tests), and `pipx run ruff==0.8.6 check`.
