# Raised the Ada environment's step function from silver to gold (#191)

- **Who:** Alef Keuffer (`Alef-Keuffer`), test driver
- **Tools:** Claude Code (Claude Opus 5.5); `mattpocock-skills:implement`, `mattpocock-skills:code-review`
- **Goal:** `#191`: gold contracts for the environment's `Step` function (`ada/src/driver/environment.adb`), as ADR-0014 requires
- **Context given:** issue `#191`, `AGENTS.md`, `ada/AGENTS.md`, TEST.md section 3.1, `docs/adr/0014-ada-implementation-is-spark-throughout.md`, `ada/src/driver/environment.adb` (after `#190`), `ada/src/system/river_hardware.ads` (Contract_Cases pattern)
- **Prompt (summary):** `/implement #191 as test driver`.
- **Outcome:** Accepted. Nothing copied from the airlock. `Step` now carries `Pre => Env_Invariant (S)` (plus `Is_Valid_Action` for a sent action), `Post => Env_Invariant (Next)` and `Is_Valid_Action (Next, Action)`, and 20 `Contract_Cases`, one per TEST.md section 3.1 rule, each with `Implements:`:
  - road replies: `Green` (a car at the light enters, again after `Stopped`), `Red` (an arriving car waits), `Entered` (the oldest in-flight car crosses, `Leave` due `car_cross` later), `Stopped` (the oldest in-flight car waits for the next `Green`);
  - river replies: `Green`, `Red` (every planned `Pass` cancelled, an in-flight `Pass` not recalled), `Passed` (the oldest in-flight boat is in the channel, its `TurnBack` cancelled, `Leave` due `boat_pass` later, the next boat promoted to first waiting), `Stopped` (the boat stays at the approach, its `TurnBack` stays planned);
  - tick: `RUN_LIMIT` failure; the first boat waiting plans `Pass` `boat_enter` after the later of `Green` and becoming first; otherwise nothing planned. Both pick the earliest due action, no due candidate beating it in time, then scenario-file order (`Is_Earliest`);
  - each sent action (`Enter`, a car waiting at `Red`, car `Leave`, `Arrive`, `TurnBack` cancelling a planned `Pass`, `Pass`, boat `Leave`);
  - completion after `QUIET_TIME` (`Is_Quiet`, now one expression), and a last case for every other input: state unchanged, nothing sent.
  - Ghost invariants: `Inv_Road_Inflight` and `Inv_River_Inflight` (each in-flight queue holds distinct cars or boats, each with its `Enter` or `Pass` in flight, oldest first, bounded by its capacity), `Inv_Pass_Plan` (`Current_First_Boat` is the first boat waiting, and only it may have a planned `Pass`, while at the approach).
  - Body changes, behaviour kept: the two FIFO types and their four procedures became one generic `Index_FIFOs` (instantiated for cars and boats) with expression functions `Element`, `Pushed`, `Popped`, holding `Items (1)` as the oldest and shifting on pop (at most 128 entries) instead of a ring, because the ring's wrap-around arithmetic timed out the distinctness proofs. The `Apply_*` procedures and `Plan_Pass` were folded into `Step`; the candidates of `Select_Action` became expression functions (`Car_Candidate`, `Boat_Turn_Back_Candidate`, `Boat_Candidate`) considered in the same order. Index checks that the invariant now proves were dropped. `Update_First_Waiting` now takes the state and clears the planned `Pass` of a boat that stops being first: the invariant shows this never happens on a reachable state, and it states D17's "only the first boat waiting plans a `Pass`" directly.
  - Four `pragma Assert` hints guide the in-flight queue proofs; without them GNATprove ran past 10 minutes. Zero `pragma Annotate`, zero `pragma Assume`, level 2, no per-unit bump.
  - `alr test` passes: 33 unit tests, every scenario `ok` in `scenariocheck`, and GNATprove proves all 2720 checks of `ada/` (2537 before).
- **Where it was wrong:** It first dropped the `Env_Input` and `Decision` types while rewriting the file (caught by the compiler), and first kept the ring buffer, whose proofs timed out.
- **Caught by:** the compiler and GNATprove.
- **Harness fix:** None.
