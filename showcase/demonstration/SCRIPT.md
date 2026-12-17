# Demonstration script

30 minutes on Alef's laptop: 25 minutes of content, 5 minutes of buffer. Decisions: [demo script grilling record](../../docs/grilling/2026-12-17-demo-script.md). The stops are the [Demonstration page](README.md)'s; open its presenter notes for each stop's ids and likely question.

Measured on this laptop on 2026-12-17, warm, one at a time:

| One command | Time |
| :- | :- |
| Java, `mvn -f java/pom.xml verify` | 8:09 |
| Ada/SPARK, `alr test` | 1:08 |
| Rust, `cargo test` + Clippy | 1:05 |
| Live mode, the S1 variation | 13 s |

Rule on stage: one one-command at a time, and never during live mode. The timing scenarios must not compete for the CPU.

## Before: T-30 minutes

1. Update and build, from the repository root:

   ```sh
   git switch main && git pull
   (cd ada && alr build)
   ```

2. Build the offline report and serve it (terminal 4, left running):

   ```sh
   out="$HOME/liftbridge-demo"; rm -rf "$out"
   python3 showcase/build/offline.py "$out" --process origin/main
   python3 -m http.server 8293 --bind 127.0.0.1 --directory "$out"
   ```

3. Start live mode (terminal 5, left running): `python3 site/serve.py 8000`
4. Rehearsal test: `node --test showcase/demonstration/browser.test.js`
5. Type each one-command, without Enter, in its own terminal tab:
   - Terminal 1, Java: `mvn -f java/pom.xml verify`
   - Terminal 2, Ada/SPARK: `cd ada && alr test`
   - Terminal 3, Rust: `cd rust && cargo test && cargo clippy --all-targets -- -D warnings`
6. Browser tabs, in this order:
   1. <http://127.0.0.1:8293/> (Overview)
   2. <http://127.0.0.1:8293/specification/>
   3. <http://127.0.0.1:8293/demonstration/#stop=s1>
   4. <http://127.0.0.1:8000/live> (live mode)
7. Copy the S1 variation to the clipboard (below, segment 5).
8. Screen: 1366×768, terminal font at 20 pt or more, Do Not Disturb on, charger plugged in.
9. One timed dry run of the whole script.

Fallbacks, in order: the live run, then the captured replay (offline tabs), then <https://alef-keuffer.github.io/liftbridge-controller/>.

## On stage

### 0:00 · Diogo presses Enter in terminal 1

- `mvn verify` runs until about 8:10. Nothing else runs a one-command until it ends.

### 1 · 0:00–1:30 · Alef · Opening

Screen: Overview.

- Group 3, problem 3: a lift bridge over a canal. Cars need the span down; boats need it raised.
- Three controllers (road, river, span), each with its own thread and one bounded inbox. The span controller owns the span.
- One specification, one test plan, 19 scenarios. Agents built three implementations from them: Ada/SPARK, Java 21, Rust.
- Every implementation: 19/19 against the expected logs (`tracecheck`) and the safety properties (`safetycheck`). TLC checks the state machines.
- Today you see all three run live on this laptop.

Likely question: why three implementations? One per student (ADR-0007). The same oracles judge all three, so the specification is the contract, not any one program.

### 2 · 1:30–4:30 · Alef · Specification

Screen: Specification.

- Every item has an id: J journeys, A and E flows, P properties, T transitions, D decisions. Code says `Implements:`, tests say `Verifies:`.
- P1, the core safety property: while the span is not down, the road light is red, the barriers are confirmed down, and no car is on the span.
- Bounded responses with named times: a boat gets green within `BOAT_WAIT_LIMIT` = 30 s (P4); the road is green within `ROAD_REOPEN_LIMIT` = 25 s after the channel is clear (P5). Each states its exceptions: a car that stays, an alarm.
- The lock: at rest the road holds the span. A boat arrives: `Request`, then `Revoke` to the road; the road closes, confirms, and sends `Release`; the span rises; `Granted(River)`.
- One state machine, its transitions numbered T1, T2, …

Likely question: why does the road hold the span at rest? A real bridge stays open to cars until a boat asks; the airlock's "nobody holds it" would keep the road closed (ADR-0002).

### 3 · 4:30–6:30 · Alef · How we verify

Screen: Demonstration, stop 1 (S1).

- The expected logs were written from the specification, by sessions that never saw code.
- Step through S1: each log line names its transition. `Barriers(Down)` and the confirmation `BarriersDown` come before `Release`, and only then `Motor(Raise)`.
- `within 30000 of t1`: `tracecheck` enforces P4's bound on this line.
- `safetycheck` reads every whole log against the safety properties. TLC checks every interleaving of the model.

### 4 · 6:30–10:00 · Diogo · Java

Screen: stops 2 (S5) and 4 (S14), then terminal 1.

- S5: the barriers are down but a car is still on the span. The road releases the span only once it is clear. No timeout guesses that the car has left (ADR-0012).
- S14: the span never confirms the raise. After `SPAN_TIME` the span controller raises the alarm and keeps the span (D6: no retry).
- Terminal 1, at about 8:10: `BUILD SUCCESS`, every scenario, `scenariocheck`, SpotBugs, warnings as errors.
- Why 8 minutes: Java runs its 28 scenario runs one after another at `speed = 10`. Ada and Rust moved to `speed = 20` with 4 runs at a time.

If `mvn` has not finished by 9:30: move on, and show it at segment 7.

### 5 · 10:00–12:30 · Alef · Ada/SPARK live

Screen: terminal 2, then the live mode tab.

- Enter in terminal 2: `alr test`, about 1:10. It builds with warnings as errors, then runs AUnit, every scenario, GNATprove on every SPARK unit, and `scenariocheck`.
- While it runs: SPARK proves the absence of runtime errors. The decision functions have no I/O, threads or clock, so they can be proved and reviewed against their diagrams.
- When it is green, live mode. **This is a variation of S1**, not a file in `scenarios/`: S1's car and boat, plus a second car at 12 s while the road is closing:

  ```
  car_cross = 5000
  boat_enter = 5000
  boat_pass = 10000
  car 1 at 0
  boat 1 at 10000
  car 2 at 12000
  ```

- Paste the variation and run it: the Ada controller runs it live, on real threads, in about 13 s.
- Point at the log: the boat gets green about 19 s after it arrives (P4: 30 s). The road is green about 19 s after the channel is clear (P5: 25 s). Car 2, which arrived at the red light at 12 s, enters the span only after `Light(Green)`.
- `safetycheck`: no violation. A live run has no expected log, so `safetycheck` is its only verdict.

### 6 · 12:30–16:00 · Luís · Rust

Screen: terminal 3, then stops 3 (S3) and 5 (S20).

- Enter in terminal 3: about 1:05, every test, then Clippy with warnings as errors.
- S3, run 8: the boat reaches the signal just as the give-up time ends. The threads decide the order, so the expected log lists every order the specification allows.
- S3 runs 10 times per implementation. Every run matched one allowed order, and `safetycheck` passed every one.
- S20: three openings with overlapping cars and turn-backs. The S5 wait comes back, and no safety property breaks.
- Back to terminal 3: green.

### 7 · 16:00–17:30 · Diogo · Compare

Screen: stop 6 (Compare, S3 run 8).

- Three languages against one expected log; each row aligns the lines that matched one expected line.
- They took different allowed orders: thread scheduling, not a bug.
- (If `mvn` was late: show terminal 1 now.)

### 8 · 17:30–19:00 · Luís · Model checking

Screen: stop 7 (BrokenBarriers).

- A mutant road controller releases the span before the barriers are down.
- TLC finds the trace where the span rises with the barriers up, and reports the broken invariant `Inv_Phys_P1` (P1).
- Tests see the schedules that happened; TLC sees every interleaving of the bounded model.
- Our rule: a change to a state machine passes TLC before it reaches SPEC.md (ADR-0012).

### 9 · 19:00–24:00 · Everyone · Process

Screen: stop 8 (corrections), then Process.

**Alef, 1:15**

- `AGENTS.md` is the shared prompt: SPEC.md and TEST.md are the reference. If code and specification disagree, the agent stops and says so.
- Roles: oracle sessions write expected logs and never see code. Each session serves one role, and the ticket names it.
- The loop: grilling, then ADRs, tickets, implementation sessions, and review by another member. Every session has an agent-log entry.
- My correction: an agent left `...` gaps in four expected logs, which I caught on a reread (PR #80). Lesson: the specification was the hard part, not the code.

**Diogo, 1:15**

- My corrections, caught in review of the Java stack: `null` movement state against `java/AGENTS.md`, swallowed `InterruptedException`s, and stopped cars appended to the back of the waiting list instead of in arrival order (PRs #179, #181).
- Lesson: without a review skill, the agent over-claimed traceability tags (`P6`, `P11`, `D18`); review caught it (PRs #183–#188).

**Luís, 1:15**

- My correction: the first Rust runner ran the scenarios one at a time at `speed = 10`, about 8 minutes in CI. The agent chose it to be safe and never checked the cost.
- I saw it in a PR's CI time. Fix: `speed = 20` with 4 runs at a time, about 1.5 minutes, with the same 28 runs judged.
- Lesson: controlling the context was the hard part; programming was fast.

**Alef, 1:15**

- The retrospective: what worked (grilling first, one shared checker, small PRs) and what did not (review cost tokens, slow suites, no agreed workflow from the start).
- Each student's reflection is on Process, in their own words.

### 10 · 24:00–25:00 · Alef · Close

Screen: the live mode tab.

- One specification, three implementations, the same oracles: 19/19 each, and the safety properties checked on every log.
- People decided the protocol and the oracles; agents wrote the code; tests, TLC and review caught the agents' mistakes.
- Buffer: invite a teacher to change one number in the S1 variation and run it again.

## If something fails

- A one-command fails: say so, and read the failing scenario's name. Open its captured run on Simulation. Every failure becomes a regression scenario (AGENTS.md).
- Live mode fails: open Demonstration stop 1, the captured S1.
- The laptop or the local server fails: <https://alef-keuffer.github.io/liftbridge-controller/>.
