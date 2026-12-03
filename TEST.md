# Lift bridge controller: test plan

How the specification in [SPEC.md](SPEC.md) is verified: what is tested, and when it is enough (sections 1 and 2, independent of the language), and how the tests are built (section 3). Ids refer to SPEC.md, whose introduction lists them, and to the scenarios below (S1, S2, …). Each test is a scenario, run on the real threads: a text file saying what the cars and boats do and what goes wrong, and an expected log, the messages the system must log, written from the specification.

## 1. Criteria

The tests are adequate when:

1. **Coverage.** The scenarios exercise every journey and every alternative and exception flow of SPEC.md, section 2.1, and reach every state and take every transition of every state machine (road controller, river controller, span controller), as section 2 shows.
2. **Requirements verification.** Every temporal property of SPEC.md, section 2.2, is challenged by at least one scenario, and checked from the event log. The actual logs match the expected logs, timing bounds included, and the expected logs are written from the specification, never from the program's output: when they differ, the specification decides whether the code or the specification is wrong. The safety properties are also checked over each whole log (section 3.2), since a gap (`...`) in an expected log may hide a violation.
3. **Concurrency.** Where several outcomes are possible because of the threads' schedule, the scenario runs several times, 10 for the race scenarios, and every run must match one of the outcomes its expected log allows.
4. **Design conformance.** The code of each decision function is reviewed against its state machine (SPEC.md, section 3.3): every transition, with its guard, outputs and next state; nothing more; and every other message ignored (the sneak paths). The expected logs also check the messages between the components against the specified scenarios and the protocol by which the span is shared (SPEC.md, D3). The review is repeated after every change to a state machine or its code.

**Limitations.** Passing these tests is evidence that the tested scenarios are right, not proof for every interleaving of the threads. Only a stuck movement, of the barriers or the span, is simulated as a fault (S12 to S15); lost or duplicated messages, and other sensor faults, are not.

## 2. Test scenarios

The scenarios (S1, S2, …), in the order they are implemented, each with what happens, its inputs, its expected log and the transitions it adds.

| # | Scenario | What happens | Inputs | Expected log | New transitions |
|---|---|---|---|---|---|
| S1 | Main scenario (J1, J2; P1 to P5, P10, P11) | A car crosses the bridge at rest and has left the span before a boat arrives. The boat gets an opening: the road light turns red, the barriers go down after the clearance time, and the road gives the span back as soon as they are down; the span rises, the boat signal turns green, then red as the boat enters the channel; once the boat has left it, the span lowers and the road reopens. No boat waits when the river's wait between openings ends, so the river is idle again. | car 1 at 0 s; boat 1 at 10 s; `car_cross` 5 s, `boat_enter` 5 s, `boat_pass` 10 s; default travel times | all of it, as in the sequence diagram of SPEC.md, section 3.2 ([`s1_main.expected.txt`](scenarios/s1_main.expected.txt)) | T1 to T4, T7 to T17, T21, T23, T25 |
| S2 | The give-up (E1; P4, P6, P7) | A boat waits at the bridge at rest and gets an opening, but turns back 10 s after it arrives, while the span rises: it leaves the approach, and the river notes that no boat waits, but its `Request` stands. The boat signal turns green with no boat to pass it, and the give-up time ends: the signal turns red, and the opening ends with no boat passing. The channel clearance time passes with the channel clear; then the span lowers and the road reopens, and no boat waits for the next opening. | boat 1 at 0 s, turns back at 10 s; default travel times | all of it ([`s2_give_up.expected.txt`](scenarios/s2_give_up.expected.txt)) | T18, T20 |
| S3 | The race at the give-up (J2, E1; P2, P5, P6, P7) | A boat waits at the bridge at rest and gets an opening, and enters the channel just as the give-up time ends. Either it enters first and passes as in S1; or the give-up time ends first and the boat signal turns red, and then the boat either saw red and stays at the approach, out of the channel, or was passing the signal as it turned red and enters during the channel clearance time (AS6), so the span lowers only once it has left. A boat passing the signal leaves the approach just before it enters the channel, so in that last outcome the give-up `Timeout` comes before or after its `ApproachClear`. A boat that saw red turns back 80 s after it arrived, during the river's wait between openings, so that it asks for no second opening (S8 serves a boat that stays). | boat 1 at 0 s, turns back at 80 s; `boat_enter` 20 s (`BOAT_GIVE_UP`), `boat_pass` 10 s; default travel times; run 10 times | from the boat signal turning green to the road reopening, in four alternatives: three outcomes, the last in two orders; how often each happened is reported ([`s3_give_up_race.expected.txt`](scenarios/s3_give_up_race.expected.txt)) | T19, in the runs of the third and fourth alternatives only (S4 takes it every time) |
| S4 | A boat passing the signal as it turns red (E1; P2, P5, P6, P7) | A boat waits at the bridge at rest and gets an opening. It passes the boat signal 19 s after it turns green, while it is still green, leaving the approach, and reaches the channel sensor 3 s later: the give-up time ends between the two, so the signal turns red with the boat already past it. The boat is seen in the channel during the channel clearance time (AS6), so the span lowers only once it has left. | boat 1 at 0 s; `boat_enter` 19 s, `boat_reach` 3 s, `boat_pass` 10 s; default travel times | all of it ([`s4_passing_at_red.expected.txt`](scenarios/s4_passing_at_red.expected.txt)) | T19 |
| S5 | A car stays on the span (A1; P1, P4) | A car is on the span when a boat arrives, and stays there 40 s, longer than `CROSSING_TIME`. The road closes, but gives the span back only once the car has left; the boat waits longer than `BOAT_WAIT_LIMIT`, which P4 allows when a car stays (AS4, grilling record, Q14). Then the opening goes on as in S1. | car 1 at 0 s; boat 1 at 5 s; `car_cross` 40 s; default travel times | all of it ([`s5_car_stays.expected.txt`](scenarios/s5_car_stays.expected.txt)) | T5, T6 |
| S6 | A car passing the road light as it turns red (A3; P1, P4, P5, P10, AS7, D13) | A car passes the road light 1 s before a boat arrives, while it is still green, and reaches the span 2.5 s later, after the light has turned red. The barriers go down only after the clearance time, so the road has seen the car on the span when they are down, and gives the span back only once it has left. A road that lowered its barriers at once would have them down before the car is seen, and raise the span under it. | car 1 at 9 s; boat 1 at 10 s; `car_reach` 2.5 s, `barrier_travel` 0.5 s; other times default | all of it ([`s6_clearance.expected.txt`](scenarios/s6_clearance.expected.txt)) | none |
| S7 | Two boats, one per opening (A2; P8, P9, D7) | A boat gets an opening, and a second arrives while the first is in the channel, with the boat signal red: it waits. Once the river's wait between openings has ended, the road having been open its minimum time, the river asks for the next opening, and the second boat passes. | boat 1 at 0 s; boat 2 at 30 s; default times | all of it ([`s7_two_boats.expected.txt`](scenarios/s7_two_boats.expected.txt)) | T22, T24 |
| S8 | A boat that stays after a give-up (E1, A2; P6, P8, P9) | A slow boat gets an opening but would pass the boat signal only 25 s after it turns green: it sees the signal turn red at the give-up time and stays at the approach, and the opening ends with no boat passing. The river still knows that it waits, and asks for the next opening once its wait between openings has ended (boat give-up, Q5). The boat is as slow again, and turns back during that second green, so that the run ends: that opening also ends at the give-up time. | boat 1 at 0 s, turns back at 130 s; `boat_enter` 25 s; default times | all of it ([`s8_stays_after_give_up.expected.txt`](scenarios/s8_stays_after_give_up.expected.txt)) | none |
| S9 | A boat arriving while the span lowers (A2; P8, P9) | A boat gets an opening, and a second arrives once the first has left, while the span lowers. The river, waiting between openings, notes it, and asks for the next opening once its wait has ended, the road having reopened in between. (Before issue #9 the river asked at once and was never answered: the deadlock that the river's wait removes.) | boat 1 at 0 s; boat 2 at 45 s; default times | all of it ([`s9_arrives_lowering.expected.txt`](scenarios/s9_arrives_lowering.expected.txt)) | none |
| S10 | A boat turning back between openings (A2; D17, D18) | As S9, but the second boat turns back after the road has reopened, before the river's wait ends: the river asks for no opening, and is idle again. | boat 1 at 0 s; boat 2 at 45 s, turns back at 70 s; default times | all of it ([`s10_turns_back_between.expected.txt`](scenarios/s10_turns_back_between.expected.txt)) | none |
| S11 | A boat arriving while the road reopens (A2; P8, P9) | As S9, but the second boat arrives once the span is down, while the barriers rise. The river notes it, and asks for the next opening once its wait between openings has ended. (Before issue #9 the span controller's `Revoke` reached the road while it reopened, and was ignored: the other half of the deadlock.) | boat 1 at 0 s; boat 2 at 54 s; default times | all of it ([`s11_arrives_reopening.expected.txt`](scenarios/s11_arrives_reopening.expected.txt)) | none |
| S12 | The barriers stuck going down (E2; P4, P11, P12) | A car is on the span when a boat arrives. The road light turns red and, after the clearance time, the barriers start down, but never confirm it: `BARRIER_TIME` later the road controller enters a fault and raises the alarm. It keeps the span, so the span never rises and the boat waits until restart. The car leaves the span after the fault, and the road ignores it. | car 1 at 0 s; boat 1 at 1 s; `car_cross` 10 s; the barriers' 1st movement, going down, never confirmed; other times default | all of it ([`s12_barriers_stuck_down.expected.txt`](scenarios/s12_barriers_stuck_down.expected.txt)) | T26 |
| S13 | The barriers stuck going up (E2; P5, P8, P11, P12) | A boat gets an opening as in S1, but once the span is down the barriers never confirm that they are up: `BARRIER_TIME` later the road controller enters a fault and raises the alarm, and the road light stays red. A second boat arrives after the fault; once the river's wait between openings has ended it asks for the next opening, but the road ignores the span controller's `Revoke`, so the boat waits until restart. | boat 1 at 0 s; boat 2 at 60 s; the barriers' 2nd movement, going up, never confirmed; default times | all of it ([`s13_barriers_stuck_up.expected.txt`](scenarios/s13_barriers_stuck_up.expected.txt)) | T27 |
| S14 | The span stuck rising (E3; P4, P11, P12) | A boat waits at the bridge at rest; the road closes and gives the span back, but the span never confirms that it is raised: `SPAN_TIME` later the span controller enters a fault and raises the alarm. Neither side is granted the span: the road stays closed, the boat signal red, and the boat waits until restart. | boat 1 at 0 s; the span's 1st movement, rising, never confirmed; default times | all of it ([`s14_span_stuck_raising.expected.txt`](scenarios/s14_span_stuck_raising.expected.txt)) | T28 |
| S15 | The span stuck lowering (E3; P5, P8, P11, P12) | As S7, a second boat arrives while the first is in the channel; once the first has left, the span never confirms that it is down: `SPAN_TIME` later the span controller enters a fault and raises the alarm, and the road stays closed. Once the river's wait between openings has ended it asks for the next opening, but the span controller ignores the `Request`, so the second boat waits until restart. | boat 1 at 0 s; boat 2 at 30 s; the span's 2nd movement, lowering, never confirmed; default times | all of it ([`s15_span_stuck_lowering.expected.txt`](scenarios/s15_span_stuck_lowering.expected.txt)) | T29 |

Each transition of the state machines has an id in SPEC.md, section 3.3: T1 to T8, T21, T26 and T27 for the road controller, T9 to T12, T18 to T20 and T22 to T25 for the river controller, T13 to T17, T28 and T29 for the span controller. Each `Fault` state is reached only by the fault scenarios, S12 to S15. The last column of the table gives the transitions each scenario adds to those before it.

To test more, add a scenario file and its expected log: one test runs every file in the folder.

## 3. Test implementation

Three terms of the test tooling, defined here: an **actual log** is the event log of one run, written by an implementation's test driver in tracecheck's format; a **run** is one execution of a scenario, from the start of the system until the test driver stops it, and a scenario whose expected log has alternatives has 10 (section 3.3); a **violation log** is a hand-made log that breaks a safety property, used by the safety checker's own tests.

### 3.1 Scenario files and expected logs

Every scenario has a scenario file and an expected log in `scenarios/`, shared by every implementation, in the airlock's format (its TEST.md, section 3.3):

- A scenario file (`scenarios/<name>.txt`) has one item per line, and text after `#` is a comment. Its parameters hold for the whole run, wherever they are written; its other items say when each car and boat arrives, and which movement never gets its confirmation.

```text
car_reach = 0            # the span sensor sees a car 0 ms after it passes the road light (default CAR_REACH)
car_cross = 5000         # a car drives off the span 5000 ms after driving onto it (default CAR_CROSS)
boat_enter = 5000        # a boat passes the boat signal 5000 ms after it turns green (default BOAT_ENTER)
boat_reach = 0           # the channel sensor sees a boat 0 ms after it passes the boat signal (default BOAT_REACH)
boat_pass = 10000        # a boat leaves the channel 10000 ms after entering it (default BOAT_PASS)
barrier_travel = 4000    # the barriers take 4000 ms to go down or up (default BARRIER_TRAVEL)
span_travel = 15000      # the span takes 15000 ms to rise or lower (default SPAN_TRAVEL)
stuck = span 2           # the fault: the span's 2nd movement, its first lowering, is never confirmed (default none)
car 1 at 0               # car 1 reaches the road light at 0 ms
boat 1 at 10000          # boat 1 reaches the approach at 10000 ms
boat 2 at 30000 turns back at 40000   # boat 2 reaches the approach at 30000 ms and turns back at 40000 ms
```

The test driver plays the cars and boats; they talk only to the fake hardware (SPEC.md, D4). A car that reaches the road light while it is green passes it and drives onto the span `car_reach` later (AS7); while it is red, the car waits and passes it when it turns green (AS1). A boat that reaches the approach is seen there at once. When the boat signal turns green, the first boat waiting passes the signal `boat_enter` later, leaving the approach before it enters the channel (SPEC.md, D17), and the channel sensor sees it `boat_reach` after that (AS2, AS6), unless it has seen the signal turn red before it passes it: it then stays at the approach, and waits for the next green (E1). A boat that turns back leaves the approach at that time, unless it has passed the boat signal by then, and does nothing more. The fake hardware moves the barriers in `barrier_travel` and the span in `span_travel`, then confirms, except the one movement that `stuck` names, which it never confirms. The movements of the barriers, or of the span, are counted from the start of the run, both ways alike: `stuck = barriers 1` is the barriers' first going down, `stuck = barriers 2` their first going up, `stuck = span 1` the span's first rise and `stuck = span 2` its first lowering. The cars and boats ignore the alarm (AS1, AS2). A run ends when no car or boat action is still planned and no message has been logged for `QUIET_TIME`, longer than any controller's timer, so the river's wait between openings always ends in the log. The test driver then stops every thread and returns the whole log.
- Its expected log (`scenarios/<name>.expected.txt`) has one line per message to or from a component, in order, in the exact text of SPEC.md's table of the messages. A line `...` stands for any number of messages, a line `or` separates alternatives, and a label (`t1:`) lets a later line bound its time (`after <ms> of t1`, `within <ms> of t1`), with the required time of SPEC.md named in a comment. The full notation is in [tracecheck/README.md](tracecheck/README.md).

The expected logs are written before any code, by oracle sessions that never see code, and approved in review by a member other than their author: they are independent oracles by construction. Never copy an actual log into an expected log (criterion 2).

The test driver only runs the scenarios and writes each actual log to `<implementation>/target/scenarios/<name>.actual.txt`, or one file per run for a scenario with alternatives (section 3.3). [`tracecheck`](tracecheck/README.md), copied unchanged from the airlock, compares each with its expected log, in order and within the time bounds; scenariocheck runs it on every actual log (section 3.2). It can also be run by hand: `python tracecheck/tracecheck.py --dir scenarios <implementation>/target/scenarios`.

### 3.2 Safety over the whole log, and the one checking step

Every actual log is also checked whole against the safety properties of SPEC.md, section 2.2, by one shared checker, in Python with its standard library only, in `safetycheck/`, next to tracecheck (SPEC.md, D10; [ADR-0008](docs/adr/0008-one-python-step-checks-every-implementation.md)). No implementation has a safety check of its own.

The shared checker is [`safetycheck/safetycheck.py`](safetycheck/safetycheck.py). It reads actual logs in tracecheck's format, checks P1 to P3, P7, P9, P10 and P12 over each whole log, and names the property and the line of every violation. Its exit code is 0 if every log is safe, 1 if one is not, and 2 if a file cannot be read or holds a line that is not in SPEC.md's table of the messages, so a test can run it and fail when it does. It needs Python 3.8 or later, and nothing else:

```
python safetycheck/safetycheck.py --dir <implementation>/target/scenarios
python safetycheck/safetycheck.py <implementation>/target/scenarios/s1_main.actual.txt
```

Its own tests, `python -m unittest discover safetycheck`, check that every expected log with no gap passes, each line timed as early as its bounds and timers allow, and that the violation logs of each property fail, naming it and the line.

One shared Python step, `scenariocheck/`, next to `tracecheck/` and `safetycheck/`, checks an implementation's whole folder of actual logs ([ADR-0008](docs/adr/0008-one-python-step-checks-every-implementation.md)):

```
python scenariocheck/scenariocheck.py SCENARIOS ACTUALS
python scenariocheck/scenariocheck.py scenarios <implementation>/target/scenarios
```

It pairs each expected log `<name>.expected.txt` in SCENARIOS with its actual log `<name>.actual.txt` in ACTUALS or, for a scenario with alternatives, with its run files `<name>.run<k>.actual.txt`, k from 1 to 10 (section 3.3). It runs tracecheck and the safety checker on each actual log, and reports how often each alternative matched. It fails on a scenario with alternatives that has fewer than 10 runs, on an expected log with no actual log, and on an actual log with no expected log, so that a scenario that did not run cannot pass. Its exit code is 0 if every log passes, 1 if one fails, and 2 if a file cannot be read, like the tools it calls. It needs Python 3.8 or later and its standard library only. tracecheck stays unchanged.

The linter is Ruff, pinned at 0.8.6 and set up in [`ruff.toml`](ruff.toml) for Python 3.8. It lints `safetycheck/` and `scenariocheck/`; `tracecheck/` is copied unchanged from the airlock, so it is compiled but not linted. Run it from the repo root with `pipx run ruff==0.8.6 check` (or `ruff check`, with that version installed). CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs the linter and the tests of `safetycheck/` and `scenariocheck/` on Python 3.8 for every pull request and every push to `main`, and fails on any finding or failed test. Each implementation adds its own linter and tests to that workflow once its folder exists. Each runs every test and its linter with one command, from its folder, and fails on any warning ([ADR-0007](docs/adr/0007-three-implementations-one-owner-each.md)). That command runs scenariocheck as its last test, on the actual logs its tests have just written, and fails when it fails, so a local run fails as CI does ([ADR-0008](docs/adr/0008-one-python-step-checks-every-implementation.md)):

| Folder | One command |
|---|---|
| `rust/` | `cargo test && cargo clippy --all-targets -- -D warnings` |
| `java/` | `mvn verify`: JUnit 5, compiler warnings as errors, then SpotBugs (threshold `Low`), which fails the build on any finding |
| `ada/` | `alr test && alr gnatprove` (Alire 2): AUnit as an Alire dependency with GNAT warnings as errors (`-gnatwa -gnatwe`), then GNATprove on the decision functions |

### 3.3 Repeated runs

A scenario whose expected log has alternatives runs 10 times, the others once. The required race scenario, S3, is a boat entering the channel just as its give-up time ends; its expected log allows both outcomes: the boat passes, or the boat signal turns red and the span lowers only once the channel is clear (whether the boat then stays at the approach, until it turns back, or enters during the channel clearance time, its `ApproachClear` before or after the give-up `Timeout`). The test driver writes each run's actual log to `<name>.run<k>.actual.txt`, k from 1 to 10; scenariocheck checks every run against the expected log, reports how often each alternative matched, and fails on fewer than 10 runs (section 3.2).

### 3.4 Testing on real threads

Everything runs on real threads and the real clock, `speed` times faster than real time. The controller does not know it (SPEC.md, D9): the test driver divides every time by `speed` (the components' times, given when the system starts, the fake hardware's times, and the cars' and boats' times) and multiplies the times in the log back, so logs and expected logs are in the bridge's time.

The operating system decides the schedule, and threads are late by up to a few tens of milliseconds, sometimes more. So:

- No scenario depends on the order of two events less than half a second apart; where events happen together, the expected log lists every order allowed, with `or` or with a gap.
- A `within` bound allows `SLACK` more than the requirement, since threads are late. An `after` bound allows nothing less: a correct timer never fires early. That relies on the implementation logging the start of a timer before it sets its deadline.
- The timing of a scenario differs between runs, so a failure may not repeat: run it again, and read its actual log. Every failure found by a test becomes a regression scenario.

| Name | Value | Meaning |
|---|---|---|
| `CAR_REACH` | 0 ms | test driver: time a car takes from passing the road light to being seen by the span sensor, unless the scenario file says otherwise; at most `CLEARANCE_TIME` (AS7) |
| `CAR_CROSS` | 5 000 ms | test driver: time a car stays on the span, unless the scenario file says otherwise; at most `CROSSING_TIME` (AS4) |
| `BOAT_ENTER` | 5 000 ms | test driver: time a boat takes to pass the boat signal after it turns green, unless the scenario file says otherwise |
| `BOAT_REACH` | 0 ms | test driver: time a boat takes from passing the boat signal to being seen by the channel sensor, unless the scenario file says otherwise; at most `CHANNEL_CLEARANCE` (AS6) |
| `BOAT_PASS` | 10 000 ms | test driver: time a boat stays in the channel, unless the scenario file says otherwise |
| `BARRIER_TRAVEL` | 4 000 ms | fake hardware: time the barriers take to go down or up, unless the scenario file says otherwise; less than `BARRIER_TIME` (AS5) |
| `SPAN_TRAVEL` | 15 000 ms | fake hardware: time the span takes to rise or lower, unless the scenario file says otherwise; less than `SPAN_TIME` (AS5) |
| `QUIET_TIME` | 60 000 ms | test driver: how long the log must stay quiet, with no car or boat action planned, before a run ends; more than the longest timer, `NEXT_OPENING_DELAY` |
| `SLACK` | 500 ms | how late a bounded line may be beyond its bound (`tracecheck --slack`, its default): well above the threads' lateness at any `speed` the tests use |
