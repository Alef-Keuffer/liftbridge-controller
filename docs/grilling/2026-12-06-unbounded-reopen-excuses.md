# Grilling record: the bounded responses when the boat signal does not confirm its red

Held on 2026-12-06 in T3 Code (Claude Code, Claude Opus 5.5) as **oracles**, before the spec freeze (`#88`). Cite its questions as "unbounded reopen excuses, Q1". The vocabulary is in [GLOSSARY.md](../../GLOSSARY.md), and the pre-freeze rules are in [ADR-0012](../adr/0012-tla-model-and-safety-only-checker.md).

**The problem.** [ADR-0011](../adr/0011-channel-starts-at-boat-signal.md) and [channel at signal, Q4](2026-12-03-channel-starts-at-boat-signal.md) exclude a boat signal that fails to turn red or to confirm it (`X11`): without `SignalRed` the river stays in `Confirming`, keeps the span raised and the road closed, with no alarm and no bound on the road's reopening. The bounded responses still say otherwise:

- `P5` starts at `In(River, ChannelClear)` and excuses only an alarm. On `T35` the channel clears before `SignalRed`, so a missing confirmation makes `P5` false.
- `P6`, as the `#88` checklist words it, reopens the road within `ROAD_REOPEN_LIMIT` of the give-up `Out(River, Signal(Red))`, excused only when a boat enters before `SignalRed` (`T19`). A give-up red that is never confirmed makes `P6` false.
- `P4` applies only while the road is open, and `P8` starts at an `Out(River, Release)` that never comes (`P13`), so a boat that arrives meanwhile waits with no bound, and nothing says so.

PR #94's `model/LiftBridge.tla` does not show this: `WF_vars(HwRiverProcess)` makes every `Signal(Red)` produce a `SignalRed`, so `Prop_RoadReopens` holds there and does not cover `X11`.

`X11` stays an exclusion. No river alarm, no `SIGNAL_TIME`, no change to `M2`.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | The excuse in `P5` and `P6` moves the anchor rather than dropping the bound: when the boat signal confirms its last red only after the trigger, the bound counts from that `In(River, SignalRed)`, and there is no bound if it never comes (`X11`). Once the signal has confirmed, the controller still owes `SPAN_TIME + BARRIER_TIME`. Rejected: a pure excuse ("not confirmed when the bound ends"), which also excuses a controller that does nothing after a late confirmation. | `#88` |
| Q2 | `P4` and `P8` get no `X11` excuse: no `Out(River, Signal(Red))` lies between their trigger and their `Out(River, Signal(Green))`, so such a clause could never apply. Under `X11` neither starts: the road never reopens (`P4`) and the river never sends `Release` (`P8`, `P13`). `X11`'s row says that a boat arriving meanwhile is not served either. Their existing excuses (a car on the span, an alarm) stay. | `#88` |
| Q3 | `model/LiftBridge.tla` (PR #94) stays as it is. `WF_vars(HwRiverProcess)` assumes a working signal, so `Prop_RoadReopens` and `Prop_WaitingBoatGetsGreen` prove the bounds only when every `Signal(Red)` is confirmed; `X11` lies outside the model. No TLC run: no transition changes. | PR #94 unchanged |
| Q4 | No scenario, expected-log or ADR change. The fake river hardware confirms `SignalRed` at once and has no `stuck = signal` (channel at signal, Q4), so `tracecheck`'s `within` bounds see no difference. ADR-0011 already decided "no bound". | `#90`, `#96` unchanged |
| Q5 | `P5`: WHEN `In(River, ChannelClear)` → WITHIN `ROAD_REOPEN_LIMIT`: `Out(Road, Light(Green))`, UNLESS the boat signal confirms its last red (the `In(River, SignalRed)` that follows the last `Out(River, Signal(Red))`) only after that `ChannelClear` (`T35`): the bound then counts from that `In(River, SignalRed)`, and there is no bound if it never comes (`X11`); or an `Out(Span, Alarm)` or `Out(Road, Alarm)` comes first (`E2`, `E3`, `D6`). | `#88` |
| Q6 | `P6`, second sentence: if no boat has entered the channel by then (`E1`), the road is open again within `ROAD_REOPEN_LIMIT` of that `Out(River, Signal(Red))`, UNLESS a boat enters the channel before `In(River, SignalRed)` (`T19`; `P5` then applies once it has left); or the boat signal confirms that red later: the bound then counts from that `In(River, SignalRed)`, and there is no bound if it never comes (`X11`); or an `Out(Span, Alarm)` or `Out(Road, Alarm)` comes first (`E2`, `E3`, `D6`). The first sentence (green at most `BOAT_GIVE_UP`) is about the command and stays. In the tests the confirmation comes within `SLACK`. | `#88`; replaces the `P6` checklist line |
| Q7 | `X11`: a boat signal that fails to turn red, or to confirm a red (`SignalRed`): the river keeps the span raised and the road closed, with no alarm and no bound. `P5` and `P6` then have no bound; `P4` and `P8` never start, so a boat that arrives meanwhile is not served either. The TLA+ model assumes a working signal (`WF_vars(HwRiverProcess)`). | `#88` |

## For the tickets

- **Update `#88`:** in the pre-freeze checklist comment, replace the `P6` line with Q6, add a `P5` line with Q5, and extend the `X11` line with Q7.
- **No change to PR #94 (`model/LiftBridge.tla`), `#90` or `#96`.**
