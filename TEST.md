# Lift bridge controller: test plan

How the specification in [SPEC.md](SPEC.md) is verified: what is tested, and when it is enough (sections 1 and 2, independent of the language), and how the tests are built (section 3). Ids refer to SPEC.md, whose introduction lists them, and to the scenarios below (S1, S2, …). Each test is a scenario, run on the real threads: a text file saying what the cars and boats do and what goes wrong, and an expected log, the messages the system must log, written from the specification.

## 1. Criteria

The tests are adequate when:

1. **Coverage.** The scenarios exercise every journey and every alternative and exception flow of SPEC.md, section 2.1, and reach every state and take every transition of every state machine (road controller, river controller, span controller), as section 2 shows.
2. **Requirements verification.** Every temporal property of SPEC.md, section 2.2, is challenged by at least one scenario, and checked from the event log. The actual logs match the expected logs, timing bounds included, and the expected logs are written from the specification, never from the program's output: when they differ, the specification decides whether the code or the specification is wrong. The safety properties are also checked over each whole log (section 3.2), since a gap (`...`) in an expected log may hide a violation.
3. **Concurrency.** Where several outcomes are possible because of the threads' schedule, the scenario runs several times, 10 for the race scenarios, and every run must match one of the outcomes its expected log allows.
4. **Design conformance.** The code of each decision function is reviewed against its state machine (SPEC.md, section 3.3): every transition, with its guard, outputs and next state; nothing more; and every other message ignored (the sneak paths). The expected logs also check the messages between the components against the specified scenarios and the protocol by which the span is shared (SPEC.md, D3). The review is repeated after every change to a state machine or its code.

**Limitations.** Passing these tests is evidence that the tested scenarios are right, not proof for every interleaving of the threads.

## 2. Test scenarios

The scenarios (S1, S2, …), in the order they are implemented, each with what happens, its inputs, its expected log and the transitions it adds.

| # | Scenario | What happens | Inputs | Expected log | New transitions |
|---|---|---|---|---|---|

To test more, add a scenario file and its expected log: one test runs every file in the folder.

## 3. Test implementation

### 3.1 Scenario files and expected logs

Every scenario has a scenario file and an expected log in `scenarios/`, shared by every implementation, in the airlock's format (its TEST.md, section 3.3):

- A scenario file (`scenarios/<name>.txt`) has one item per line, and text after `#` is a comment. Its parameters hold for the whole run; its other items say when each car and boat arrives, and which movement never gets its confirmation. The items for the cars and boats are fixed with S1.
- Its expected log (`scenarios/<name>.expected.txt`) has one line per message to or from a component, in order, in the exact text of SPEC.md's table of the messages. A line `...` stands for any number of messages, a line `or` separates alternatives, and a label (`t1:`) lets a later line bound its time (`after <ms> of t1`, `within <ms> of t1`), with the required time of SPEC.md named in a comment. The full notation is in [tracecheck/README.md](tracecheck/README.md).

The expected logs are written before any code, by oracle sessions that never see code, and approved by the oracles' owner: they are independent oracles by construction. Never copy an actual log into an expected log (criterion 2).

The test writes each actual log to `<implementation>/target/scenarios/<name>.actual.txt`, and [`tracecheck`](tracecheck/README.md), copied unchanged from the airlock, compares it with its expected log, in order and within the time bounds. It can also be run by hand: `python tracecheck/tracecheck.py --dir scenarios <implementation>/target/scenarios`.

### 3.2 Safety over the whole log

Every actual log is also checked whole against the safety properties of SPEC.md, section 2.2, twice (SPEC.md, D10):

- by a shared checker, in Python with its standard library only, next to tracecheck, which every implementation's tests run;
- by each implementation's own check, in its language.

The two must agree on every log: a disagreement between them is itself a finding, to be resolved against SPEC.md.

### 3.3 Repeated runs

A scenario whose expected log has alternatives runs 10 times, the others once. The required race scenario is a boat entering the channel just as its give-up time ends; its expected log allows both outcomes: the boat passes, or the boat signal turns red and the span lowers only once the channel is clear. The test reports how often each outcome happened.

### 3.4 Testing on real threads

Everything runs on real threads and the real clock, `speed` times faster than real time. The controller does not know it (SPEC.md, D9): the test driver divides every time by `speed` (the components' times, given when the system starts, the fake hardware's times, and the cars' and boats' times) and multiplies the times in the log back, so logs and expected logs are in the bridge's time.

The operating system decides the schedule, and threads are late by up to a few tens of milliseconds, sometimes more. So:

- No scenario depends on the order of two events less than half a second apart; where events happen together, the expected log lists every order allowed, with `or` or with a gap.
- A `within` bound allows `SLACK` more than the requirement, since threads are late. An `after` bound allows nothing less: a correct timer never fires early. That relies on the implementation logging the start of a timer before it sets its deadline.
- The timing of a scenario differs between runs, so a failure may not repeat: run it again, and read its actual log. Every failure found by a test becomes a regression scenario.

| Name | Value | Meaning |
|---|---|---|
| `SLACK` | 500 ms | how late a bounded line may be beyond its bound (`tracecheck --slack`, its default): well above the threads' lateness at any `speed` the tests use |
