# Java Implementation Plan (`java/`)

This plan breaks the Java 21 implementation of the lift bridge controller into **small, isolated agent sessions** so no single session needs a massive context window. Each implementation step maps 1-to-1 to a single-role GitHub issue, **its own branch**, a **stacked pull request** (`gh stack`, [docs/agents/stacked-prs.md](../docs/agents/stacked-prs.md)), and an `agent-log/` entry.

- **Owner:** Diogo Ferreira (`diogo-febra-ferreira`), holding the **test driver** and **controller** roles for `java/` ([ADR-0007](../docs/adr/0007-three-implementations-one-owner-each.md)).
- **Authoritative references (frozen per [ADR-0012](../docs/adr/0012-tla-model-and-safety-only-checker.md)):**
  - [GLOSSARY.md](../GLOSSARY.md) — domain vocabulary and forbidden synonyms.
  - [SPEC.md](../SPEC.md) — requirements, temporal properties, messages, state machines M1–M3, and 10 implementation modules.
  - [TEST.md](../TEST.md) — adequacy criteria, all 19 active scenarios (`S1`–`S3`, `S5`, `S7`–`S21`), test driver rules, and timing constants.
  - [AGENTS.md](../AGENTS.md) — repository-wide rules, forbidden constructs, agent log, and `finishsession.py`.
  - [model/LiftBridge.tla](../model/LiftBridge.tla) — formal state-machine reference for design conformance.
  - `reference/airlock/java/` (submodule pinned at `51eb571`) — structural reference only; see Section 6 for two-door assumptions and departures (`ADR-0008`).
- **One command (`TEST.md` §3.2):** `mvn verify` from `java/` — compiles with Java 21 (`-Xlint:all -Werror`), runs JUnit 5 (unit tests + system test invoking `../scenariocheck/scenariocheck.py` as its last step), and runs SpotBugs at threshold `Low` failing the build on any finding.

---

## 1. Per-Session Protocol (Mandatory for Every Step)

Every agent session executing a step from this plan **must** follow this checklist:

1. **Minimal context loading (avoid context starvation and bloat):**
   - Always read: `AGENTS.md`, `GLOSSARY.md`, `java/AGENTS.md` (already present as a stub; expanded with the module map and build workflow in Ticket J-1), and the target GitHub issue (`gh issue view <n>`).
   - Read only the relevant sections of `SPEC.md` and `TEST.md` listed in that step, plus the files in `java/` that the ticket touches.
   - Do **not** read unrelated implementation folders (`rust/`, `ada/`) unless explicitly verifying a shared tooling contract (`scenariocheck/scenariocheck.py`, `scenarios/`).
2. **Strict single-role discipline (`AGENTS.md`, `ADR-0007`):**
   - Each session serves **one role only** (`test driver`, `controller`, or `no bridge role` for planning). State it in the prompt (e.g. `Implement #<n> as controller`) and in the `agent-log/` entry.
   - `ADR-0007` rule: **"no session writes both an implementation's controller and its tests."**
   - `test driver` sessions own the build/runtime/fake-hardware/driver/CI harness and **all tests** (`MessagesTest`, `TimingTest`, `HardwareTest`, `ScenarioTest`, `BridgeTest`, plus all controller decision-function unit tests `RoadControllerTest`, `RiverControllerTest` including mandatory Criterion 1 `T35` and `T19`, and `SpanControllerTest`). They must **not** implement controller thread loops (`RoadController.run`, `RiverController.run`, `SpanController.run`) or M1–M3 `onInput` decision logic (in J-1, controller classes hold only minimal compile-time placeholder stubs so `Bridge` compiles).
   - `controller` sessions own **only** controller production code (`RoadController`, `RiverController`, `SpanController` thread loops and `onInput` decision functions) — never unit tests, `BridgeTest.java`, `scenarios/*.expected.txt`, `SPEC.md`, or `TEST.md`. If code and spec disagree, stop and report it.
   - Where a vertical slice (`J-4`–`J-9`) involves both controller changes and test changes (`PENDING` updates / cutover in `BridgeTest.java` or controller unit tests), run them as **separate single-role sessions** (a `test driver` session for the tests / `BridgeTest` and a `controller` session for `*Controller.java`), each with its own `agent-log/` entry.
3. **Branch, commit & stacked PR discipline (`docs/agents/stacked-prs.md`):**
   - **Every issue (`J-1`–`J-9`) gets its own dedicated branch** named `feat/<issue>-java-<slug>`, and **all PRs are stacked in one linear chain** on top of `main` using `gh stack` (`github/gh-stack`):
     `main` ← `J-1` ← `J-2` ← `J-3` ← `J-4` ← `J-5` ← `J-6` ← `J-7` ← `J-8` ← `J-9`.
   - Never commit directly to `main`, and never mix two issues on the same branch.
   - **Small incremental commits are preferred:** commit each logical step as soon as it is ready (e.g., build config, one module/component, a unit test, removing scenarios from `PENDING`, implementing a transition group, review/refactor fixes, and the `agent-log/` entry) rather than bundling an entire ticket into one large commit — **even if a later commit on the branch edits or refactors earlier content**. Never add agent co-author commit trailers.
   - **Starting the stack (`J-1`):** check out an up-to-date `main`, then run `gh stack init --base main feat/<j1>-java-scaffold` before the first commit (so `J-1`'s PR targets `main`).
   - **Adding each subsequent issue (`J-2`–`J-9`):** check out the previous issue's branch (the top of the stack), then run `gh stack add feat/<issue>-java-<slug>` **before the first commit** so the new branch sits on the stack from the start and its PR targets the previous branch.
   - **Updating when a lower branch moves:** update via `gh stack` — never run `git merge` into a stacked branch (`finishsession.py` enforces this).
   - **Submitting & closing out the stacked PR:** push and open the stacked PR with `gh stack submit --auto`, then set its title, body (including `Closes #<issue>` and spec IDs), assignee (`@me`), and reviewers (`Alef-Keuffer,artmear`) with `gh pr edit`. Finally, run `python3 finishsession/finishsession.py` (with no `--title`/`--body-file`, since `gh stack submit --auto` already opened the stacked PR) and confirm exit 0.
4. **Test-first workflow (`AGENTS.md`, `docs/assignment/brief.md` §6, `ADR-0007`):**
   - Before editing any decision function, verify test-first either by running `mvn test -DallScenarios=true` or in a **separate `test driver` session** that removes the slice's target scenario(s) from `PENDING` (and adds any failing Criterion 1 / decision-function unit tests) and confirms they **fail in `scenariocheck` / JUnit for the right reason**.
   - In the **`controller` session**, implement only controller code (`*Controller.java`) to make the scenarios and unit tests pass, then refactor with all enabled scenarios passing. Any follow-up unit-test additions or `PENDING` updates happen in a separate `test driver` session.
5. **Traceability, glossary, and forbidden constructs:**
   - Tag production code with `// Implements: <IDs>` (e.g. `// Implements: T3, P14, D11`) and tests with `// Verifies: <IDs>`.
   - Use exact `GLOSSARY.md` terms for domain concepts; never use its avoided words **as stand-ins for those domain concepts** (`vehicle`/`driver` for `Car`, `ship`/`vessel`/`skipper` for `Boat`, `deck`/`leaf` for `Span`, `gate`/`boom` for `Barriers`, `empty`/`free` for `Clear`, `owner` for `Holder`, `error`/`failure` for `Fault`, `coordinator`/`interlocker`/`bridge controller` for `Span controller`, `traffic light`/`road signal` for `Road light`, `river light`/`boat light` for `Boat signal`, `bridge open`/`bridge closed` for `Road open`/`Road closed`). Repository terms required by `AGENTS.md` outside those domain concepts — such as the `test driver` role and an implementation's `owner` — are not domain stand-ins and stay as named in `AGENTS.md`.
   - Respect all forbidden constructs (`AGENTS.md` + Section 6 below).
6. **Verification & design-conformance review:**
   - Run `mvn verify` from `java/` and report exact results (no warnings, zero SpotBugs findings, all tests + `scenariocheck` passing).
   - After any change to a decision function, review it line by line against `SPEC.md` §3.3 (Figures 4–6) and `model/LiftBridge.tla` — every transition, guard, output order, next state, and every ignored message (sneak paths, `TEST.md` Criterion 4).
7. **Agent log, stacked PR & `finishsession.py` (`AGENTS.md`, `docs/agents/stacked-prs.md`):**
   - Create one entry in `agent-log/YYYY-MM-DD-HHMMZ-<outcome-slug>.md` using `agent-log/README.md`'s template (UTC timestamp, student + role, tool + model + skills, goal + issue #, context given, prompt summary, outcome + spec IDs, copies from `reference/airlock/java/` with any two-door assumptions checked, and if the agent made a mistake: `Where it was wrong`, `Caught by`, `Harness fix`).
   - Commit work in small incremental commits on the issue's own stacked branch (even when later commits revise earlier ones), ending with the `agent-log/` entry. Do **not** add agent co-author commit trailers.
   - Submit the stacked PR with `gh stack submit --auto`, update its title, body (`Closes #<issue>` + spec IDs), `--add-assignee @me`, and `--add-reviewer Alef-Keuffer,artmear` with `gh pr edit`, then run `python3 finishsession/finishsession.py` (or, for Step 0's agent-log-only session on a standalone branch, run `python3 finishsession/finishsession.py` directly). Fix any exit-1 items and rerun until exit 0.
   - Have another team member (`Alef-Keuffer` or `artmear`) review and approve each PR in the stack before landing it on `main`.

---

## 2. Stacked PR Order & Full Coverage Matrix

### Linear PR Stack (`gh stack`)

Every implementation ticket (`J-1`–`J-9`) lives on its own branch stacked linearly on top of the previous one. Placing `J-3` (Java CI) right after `J-2` ensures every controller PR (`J-4`–`J-9`) automatically runs `mvn --batch-mode verify` in GitHub Actions, and stacking linearly avoids `PENDING`-list merge conflicts across controller tickets.

```mermaid
flowchart LR
    P["Step 0: Create GitHub Issues<br/>(no bridge role)"] --> J1["J-1: Scaffold, Runtime<br/>& Fake HW<br/>(test driver · base: main)"]
    J1 --> J2["J-2: Scenario Parser,<br/>Driver & BridgeTest<br/>(test driver · base: J-1)"]
    J2 --> J3["J-3: Java CI Job<br/>(test driver · base: J-2)"]
    J3 --> J4["J-4: Controller Loops & S1 Main<br/>(controller + sep. test driver · base: J-3)"]
    J4 --> J5["J-5: S2 Boat Give-Up<br/>(controller + sep. test driver · base: J-4)"]
    J5 --> J6["J-6: S5, S16 Cars on Span<br/>(controller + sep. test driver · base: J-5)"]
    J6 --> J7["J-7: S7-S11, S17, S21<br/>Contention & MinOpen<br/>(controller + sep. test driver · base: J-6)"]
    J7 --> J8["J-8: S12-S15, S18, S19<br/>Faults & Late Confirms<br/>(controller + sep. test driver · base: J-7)"]
    J8 --> J9["J-9: S3 Race, S20 Stress & T19<br/>(controller + sep. test driver · base: J-8)"]
    J9 --> W["Step 10: Final Wrap-Up,<br/>AGENT_LOG & Retrospective"]
```

### Coverage Verification (Zero Gaps, Zero Overlaps)

| Ticket | Role | Branch (`feat/<#>-...`) & PR Base | Blocked By | Scenarios Unlocked (19/19) | Transitions Added (35/35) | Criterion 1 Unit Tests (5/5) |
|---|---|---|---|---|---|---|
| **J-1** | `test driver` | `feat/<#>-java-scaffold` → `main` | — | *(none; infrastructure; compile-time controller stubs only)* | — | 3 mandatory fake-HW checks (`RoadHardware` light check, `RiverHardware` signal check, `RiverHardware` channel count) + 42 log-format checks |
| **J-2** | `test driver` | `feat/<#>-java-driver` → `J-1` | J-1 | *(all 19 run in `PENDING`)* | — | Scenario parser & timestamp conversion unit tests |
| **J-3** | `test driver` | `feat/<#>-java-ci` → `J-2` | J-2 | *(CI runs `mvn verify`)* | — | — |
| **J-4** | `controller` *(tests/`PENDING` in separate `test driver` session)* | `feat/<#>-java-s1-main` → `J-3` | J-3 | `S1` (1) | Controller thread loops (`run`) + M1: `T1, T2, T3, T4, T7, T8, T33`; M2: `T9, T10, T11, T12, T23, T25, T35, T36`; M3: `T13, T14, T15, T16, T17` (20) | `T35` (`RiverController` pure decision function, written in separate `test driver` session) |
| **J-5** | `controller` *(tests/`PENDING` in separate `test driver` session)* | `feat/<#>-java-s2-give-up` → `J-4` | J-4 | `S2` (1) | M2: `T18, T20` (2) | — *(optional M2 unit tests in separate `test driver` session)* |
| **J-6** | `controller` *(tests/`PENDING` in separate `test driver` session)* | `feat/<#>-java-s5-s16-car-span` → `J-5` | J-5 | `S5`, `S16` (2) | M1: `T5, T6` (2) | — *(optional M1 unit tests in separate `test driver` session)* |
| **J-7** | `controller` *(tests/`PENDING` in separate `test driver` session)* | `feat/<#>-java-contention` → `J-6` | J-6 | `S7`, `S8`, `S9`, `S10`, `S11`, `S17`, `S21` (7) | M1: `T31, T32`; M2: `T22, T24`; M3: `T30, T34` (6) | — *(optional M1–M3 unit tests in separate `test driver` session)* |
| **J-8** | `controller` *(tests/`PENDING` in separate `test driver` session)* | `feat/<#>-java-faults` → `J-7` | J-7 | `S12`, `S13`, `S14`, `S15`, `S18`, `S19` (6) | M1: `T26, T27`; M3: `T28, T29` (4) | — *(optional fault unit tests in separate `test driver` session)* |
| **J-9** | `controller` *(tests & cutover in separate `test driver` session)* | `feat/<#>-java-s3-s20-cutover` → `J-8` | J-8 | `S3` (10 runs), `S20` (2) + remove `PENDING` | M2: `T19` (1) | `T19` (`RiverController` pure decision function) + sneak-path checks (written in separate `test driver` session) |

*(Withdrawn items not implemented: `S4`, `S6`, `T21`, `P7`, `P10`, `AS6`, `AS7`, `CHANNEL_CLEARANCE`, `GIVE_UP_REOPEN_LIMIT`.)*

---

## 3. Step-by-Step Sessions

### Step 0 — Create All GitHub Issues for the Java Implementation

- **Role:** `no bridge role` (planning only; write no Java code).
- **Context to read:** `AGENTS.md`, `GLOSSARY.md`, `docs/agents/issue-tracker.md`, `docs/agents/stacked-prs.md`, `docs/agents/triage-labels.md`, `java/implementation-plan.md`, `docs/adr/0007-three-implementations-one-owner-each.md`, `docs/adr/0008-one-python-step-checks-every-implementation.md`.
- **Tasks:**
  1. Check existing GitHub issues (`gh issue list --state all`) so you do not duplicate an existing Java tracking issue.
  2. Create one parent tracking issue: **`Java implementation`** (assigned to `diogo-febra-ferreira`), summarizing the Java 21 stack (`mvn verify`, JUnit 5, `-Xlint:all -Werror`, SpotBugs `Low`), 19 scenarios, 35 transitions, 5 Criterion 1 unit tests, no Java safety checker (`ADR-0008`), **one dedicated branch and stacked PR per sub-issue** via `gh stack` (`main` ← `J-1` ← … ← `J-9`) with a temporary `PENDING` list keeping every PR in the stack green, and referencing `java/implementation-plan.md`.
  3. Create the **9 sub-issues** corresponding to **J-1 through J-9** below, linked to the parent issue (`--parent <parent>` or `gh api ... sub_issues`, plus `Part of #<parent>` at the top of each body).
  4. Format every sub-issue strictly per `docs/agents/issue-tracker.md`:
     - Label: `ready-for-agent`.
     - Under `## What to build`, the very first line is `Role: **test driver**.` (for J-1, J-2, J-3) or `Role: **controller**.` (for J-4 through J-9). Per `ADR-0007` (*"no session writes both an implementation's controller and its tests"*), keep controller thread loops out of J-1 (`test driver`), and clearly separate test-side tasks on J-4–J-9 (`PENDING` updates / `BridgeTest` cutover and `RoadControllerTest`/`RiverControllerTest`/`SpanControllerTest` unit tests) into **separate `test driver` sessions** (or dedicated `test driver` sub-issues).
     - Specify the ticket's own branch name (`feat/<#>-java-<slug>`) and its stacked PR base branch (`main` for `J-1`, previous ticket's branch for `J-2`–`J-9`, managed via `gh stack`).
     - List exact spec IDs, scenario IDs, transition IDs, files/modules in scope, out-of-scope boundaries, and acceptance criteria (including `mvn verify`, small incremental commits even when content is revised, Criterion 4 review where applicable, agent-log entry, stacked PR submission via `gh stack`, and `finishsession.py`).
  5. Wire GitHub native `blocked_by` edges linearly along the stack using `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>` (numeric database `.id`, not `#number`):
     - `J-1 -> J-2 -> J-3 -> J-4 -> J-5 -> J-6 -> J-7 -> J-8 -> J-9`
  6. Update the parent issue body with the table of created `#number` links and branch/stack order. Leave `java/implementation-plan.md` untouched in this session if you want `finishsession.py` to fast-path the agent-log-only commit directly to `origin/main` (if you also edit `java/implementation-plan.md`, open a normal PR instead).
  7. On a **fresh branch created from `origin/main`** (never on `main`, and not on `docs/java-implementation-plan` if it has unmerged commits), write and commit `agent-log/YYYY-MM-DD-HHMMZ-java-tickets-created.md` and run `python3 finishsession/finishsession.py`.
- **Done when:** All 10 issues (1 parent + 9 sub-issues) exist on GitHub with correct roles, labels, and `blocked_by` edges, and the agent-log entry is merged.

---

### Step 1 — Ticket J-1: Maven Scaffold, Core Runtime & Fake Hardware

- **Role:** `test driver`
- **Branch & stack base:** `feat/<#>-java-scaffold` stacked on `main` (`gh stack init --base main feat/<#>-java-scaffold`)
- **Blocked by:** Step 0 (tickets created)
- **Context to read:** Ticket J-1, `AGENTS.md`, `GLOSSARY.md`, `SPEC.md` (§2.2, §2.4, §3.1, §3.4), `TEST.md` (§1 Criterion 1, §3.1, §3.2, §3.4), `docs/adr/0007-three-implementations-one-owner-each.md`, `docs/adr/0008-one-python-step-checks-every-implementation.md`, `reference/airlock/java/` (run `git submodule update --init` if empty — log every file copied/adapted and check for two-door assumptions!).
- **What to build:**
  1. **`java/pom.xml` & `java/.gitignore`:**
     - Java 21 (`<maven.compiler.release>21</maven.compiler.release>`), compiler args `-Xlint:all` and `-Werror`.
     - JUnit 5 (`junit-jupiter`, `maven-surefire-plugin`).
     - SpotBugs (`spotbugs-maven-plugin`) bound to `verify` phase (`<threshold>Low</threshold>`, `<effort>Max</effort>`, `<includeTests>true</includeTests>`, `<failOnError>true</failOnError>`).
     - No other dependencies (`C3`).
     - Ignore `target/` in `java/.gitignore`.
  2. **Expand existing `java/AGENTS.md` & `java/README.md`:**
     - `java/AGENTS.md`: keep the existing Commits/Stacked PRs, Forbidden, and Pitfalls sections, and add a top-level `#` heading, pointer to `../AGENTS.md`, owner/role header, Java package layout (`liftbridge`) mapping all 10 `SPEC.md` §3.4 modules, `PENDING` list & `-DallScenarios=true` workflow, and the `mvn verify` one command.
     - `java/README.md`: add a `#` heading, prerequisites (Java 21+, Maven 3.9+, Python 3.8+), how to run `mvn verify` and `mvn test -DallScenarios=true`, and file map.
  3. **Core modules (`java/src/main/java/liftbridge/`):**
     - `Messages.java`: immutable enums, sealed interfaces, and records for all `SPEC.md` §3.1 messages (`Side`, `Light`, `Barriers`, `Motion`, `RoadIn`, `RoadOut`, `RiverIn`, `RiverOut`, `SpanIn`, `SpanOut`, `RoadHardwareIn`, `RiverHardwareIn`, `SpanHardwareIn`, `RoadReply`, `RiverReply`, `Entry`). Exact `format()` matching all 42 `SPEC.md` §3.1 log strings (36 sent/hardware/timer + 6 received copies) and `isReceivedCopy()` identifying inter-controller received copies (`RoadIn.Revoke`, `RoadIn.Granted`, `RiverIn.Granted`, `SpanIn.Request`, `SpanIn.Release`). Depends on nothing else (`SPEC.md` Figure 7).
     - `Timing.java`: named constants matching `SPEC.md` §2.2 (`BARRIER_TIME = 5_000`, `SPAN_TIME = 20_000`, `CROSSING_TIME = 10_000`, `BOAT_WAIT_LIMIT = 30_000`, `ROAD_REOPEN_LIMIT = 25_000`, `BOAT_GIVE_UP = 20_000`, `ROAD_MIN_OPEN = 30_000`, `NEXT_BOAT_LIMIT = 85_000`, `MILLIS_PER_SECOND = 1_000`), immutable `Timing` record (`barrierTime`, `spanTime`, `boatGiveUp`, `roadMinOpen`), `Timing.SPEC`, and `faster(long speed)` checking `speed > 0 && MILLIS_PER_SECOND % speed == 0`.
     - `RunContext.java`: `QUEUE = 16`, `POLL_MS = 2`, `FINE_PER_MS = 1_000_000L` (nanoseconds from `System.nanoTime()`), locked event log (`synchronized`, reading `System.nanoTime()` **inside** the lock!), `AtomicBoolean stop`, `elapsedNanos()`, `lastLoggedNanos()` (initialized to `0` at run start), bounded `ArrayBlockingQueue` send (retrying every `POLL_MS` while `!stopped()`) and timed poll (`min(remainingNanos, POLL_NANOS)` when a timer/due time is active), single-timer deadline helper (`SPEC.md`, D15: `StartTimer(ms)` sets the deadline *after* logging `StartTimer` and **replaces any running deadline**; `StopTimer` **clears any active deadline so a stopped timer never fires**; an expired deadline is cleared before logging `In(..., Timeout)`), and dedicated OS thread spawn/join helpers (`new Thread(...)`).
  4. **Fake hardware (`RoadHardware.java`, `RiverHardware.java`, `SpanHardware.java`):**
     - Dedicated OS threads, polling bounded inboxes at `<= POLL_MS` (or `min(remainingNanos, POLL_NANOS)` while a movement is in flight) and checking `context.stopped()` on every wake (`C2`, `D4`). Keep `SPEC.md` Figure 7 dependency directions strictly acyclic: `Bridge`, `RoadController`, `RiverController`, `SpanController`, `RoadHardware`, `SpanHardware`, and `RunContext` use `Timing`; `Messages` depends on nothing; `RiverHardware` does not use `Timing`; every other module uses `Messages`, and `Bridge`, the three controllers, and the three hardware modules use `RunContext` (`RoadHardware` and `SpanHardware` hold their default travel constants `BARRIER_TRAVEL = 4_000` and `SPAN_TRAVEL = 15_000` and take travel/stuck settings without depending on `Bridge`).
     - Fault injection (`Stuck` / `HardwareConfig` in `Bridge.java`, passing a per-hardware `stuckMovement` index — `0` for none, `1` or `2` for the 1st/2nd movement — to `RoadHardware` and `SpanHardware`).
     - Barrier and span movements modeled as nanosecond **due times** (never `Thread.sleep` blocking the inbox!), continuing to process car/controller messages while moving (`S16`).
     - `Alarm` is warning-only and does **not** cancel an in-flight movement (`S18`, `S19`).
     - Sending replies to the test driver uses bounded retries (`offer` with `<= POLL_MS` while `!context.stopped()`), never dropping replies (`SPEC.md` §3.4).
     - `RoadHardware`: tracks road light (`Green`), barriers (`Up`), barrier movement count (`0`), and span car count (`0`); `Light(Red)`/`Light(Green)` update the road light and send `RoadReply.Red`/`RoadReply.Green`; `Barriers(Down)`/`Barriers(Up)` increment the movement counter and set a `barrierTravelMs` due time (sending `BarriersDown`/`BarriersUp` when due, unless that movement matches `stuckMovement`); `Enter` checks road light -> if `Green`, increments count (sending `SpanOccupied` at `0 -> 1`) and replies `Entered`, else leaves count unchanged and replies `Stopped`; `Leave` decrements count (sending `SpanClear` at `1 -> 0`).
     - `RiverHardware`: tracks boat signal (`Red`), approach count (`0`), channel count (`0`); `Signal(Green)` updates the signal and sends `RiverReply.Green`; `Signal(Red)` updates the signal, sends `RiverReply.Red`, and immediately sends `SignalRed` to the river controller (no `Alarm`); `Arrive` increments approach count (`ApproachOccupied` at `0 -> 1`); `TurnBack` decrements approach count (`ApproachClear` at `1 -> 0`) regardless of signal; `Pass` checks signal -> if `Green`, decrements approach count (`ApproachClear` at `1 -> 0`), increments channel count (`ChannelOccupied` at `0 -> 1`), and replies `Passed` in one atomic step (`D17`, `AS11`), else leaves counts unchanged and replies `Stopped`; `Leave` decrements channel count (`ChannelClear` at `1 -> 0`).
     - `SpanHardware`: tracks span position (`Down`) and span movement count (`0`); `Motor(Raise)`/`Motor(Lower)` increment the movement counter and set a `spanTravelMs` due time (sending `Raised`/`Down` when due, unless that movement matches `stuckMovement`); treats `Alarm` as warning-only.
  5. **Minimal compile-time controller stubs (`RoadController.java`, `RiverController.java`, `SpanController.java`):**
     - Declare only the minimal public types/signatures (`State` with `AS3` initial values, `onInput` returning unchanged state and empty outputs, and a minimal no-op/wait-for-stop `run` entry) needed so `Bridge` compiles and stops cleanly.
     - **Important (`ADR-0007` role boundary):** J-1 is a `test driver` session — do **not** implement the three controller thread loops (inbox polling, D15 timer execution, `In`/`Out` logging, `Out` dispatch, `Fault` draining) or any M1–M3 decision logic here. All controller thread loops and `onInput` transitions belong to `controller` sessions starting in J-4.
  6. **`Bridge.java`:**
     - `Bridge.start(timing, hardwareConfig, context)` creates the 8 bounded `ArrayBlockingQueue<>(RunContext.QUEUE)` queues (6 inboxes + 2 reply queues), starts all 6 dedicated OS threads, exposes environment send/poll endpoints (`tryEnter`/`enter`, `leaveRoad`, `arrive`, `pass`, `turnBack`, `leaveRiver`, plus non-blocking reply polling — ensuring the test driver can send without blocking while a reply is unread and without dropping messages, `TEST.md` §3.1), and `stop()` sets the stop flag and joins all 6 threads. Knows nothing of scenarios.
  7. **Unit tests (`java/src/test/java/liftbridge/`):**
     - `MessagesTest`: verifies all 42 `SPEC.md` §3.1 log texts and `isReceivedCopy()`.
     - `TimingTest`: verifies derived constants (`BOAT_WAIT_LIMIT == 30_000`, `ROAD_REOPEN_LIMIT == 25_000`, `NEXT_BOAT_LIMIT == 85_000`) and `faster(10)` / invalid `speed` rejection.
     - `HardwareTest`: the **3 mandatory `TEST.md` Criterion 1 deterministic fake-hardware unit tests** (`Verifies: AS1, AS2, D12, D17`):
       1. `RiverHardware` channel count: two `Arrive` + `Signal(Green)`, then two `Pass` while green, then two `Leave` -> `ChannelOccupied` once on first `Pass`, nothing on first `Leave`, `ChannelClear` only on second `Leave`.
       2. `RoadHardware` road-light check: `Light(Red)` then `Enter` -> `Stopped`, nothing to road controller, car count unchanged; `Light(Green)` then `Enter` -> `Entered` and `SpanOccupied`.
       3. `RiverHardware` boat-signal check: `Arrive` + `Signal(Red)` then `Pass` -> `Stopped`, no `ApproachClear`, no `ChannelOccupied`, both counts unchanged.
- **Verification & close-out:** `mvn verify` passes cleanly; write `agent-log/` entry (including airlock copy log); commit on the stacked branch; submit/update stacked PR (`gh stack submit --auto` + `gh pr edit`); verify with `finishsession.py`.

---

### Step 2 — Ticket J-2: Scenario Parser, Test Driver & System Test Harness (`scenariocheck`)

- **Role:** `test driver`
- **Branch & stack base:** `feat/<#>-java-driver` stacked on `J-1` (`gh stack add feat/<#>-java-driver`)
- **Blocked by:** Ticket J-1
- **Context to read:** Ticket J-2, `AGENTS.md`, `java/AGENTS.md`, `GLOSSARY.md`, `TEST.md` (§3.1–§3.4), `SPEC.md` (§3.1, §3.4), `scenariocheck/scenariocheck.py`, sample scenarios in `scenarios/` (`s1_main.txt`, `s3_give_up_race.txt`, `s18_late_barriers_confirm.txt`, `s20_combined_stress.txt`).
- **What to build (`java/src/test/java/liftbridge/`):**
  1. **`Scenario.java` (parser):**
     - Parses all lines of `scenarios/<name>.txt` (stripping `#` comments, ignoring blank lines):
       - `car_cross`, `boat_enter`, `boat_pass`, `barrier_travel`, `span_travel` (defaults from `TEST.md` §3.4: `5000`, `5000`, `10000`, `4000`, `15000`; **must allow** `barrier_travel > BARRIER_TIME` and `span_travel > SPAN_TIME` for `S18`/`S19`!).
       - `stuck = none | barriers 1 | barriers 2 | span 1 | span 2` (default `none`).
       - `car <id> at <ms>`.
       - `boat <id> at <ms>` and `boat <id> at <ms> turns back at <ms2>`.
     - Preserve scenario-file line order for same-timestamp tie-breaking.
     - Fail fast with a clear error message on invalid syntax.
  2. **`ScenarioRunner.java` (test driver, `TEST.md` §3.1 & §3.4):**
     - Runs entirely on the **one calling thread** (no extra threads for cars, boats, or reply readers).
     - Divides controller times (`Timing.SPEC.faster(speed)`), hardware travel times, and scenario/driver times (`QUIET_TIME = 40_000`, `RUN_LIMIT = 300_000`) by `speed` using **integer division** (never throwing on times not divisible by `speed`).
     - Initializes view: road light `Green`, boat signal `Red`.
     - Maintains two FIFO in-flight queues (`Enter` -> `Entered`/`Stopped`; `Pass` -> `Passed`/`Stopped`).
     - **Drain-all-replies & non-blocking send loop:** before sending any action or firing any planned action, drain **every** queued reply from **both** road and river reply queues until both are simultaneously empty (applying each reply immediately so a `Red` already delivered cancels a planned `Pass` or pauses a car). Never block in `Enter`, `Leave`, `Arrive`, `Pass`, or `TurnBack` while a reply from that hardware is unread, never drop a message on a full bounded queue (retry while draining replies), and do not copy `EnvRoadCap` / `EnvRiverCap` from `model/LiftBridge.tla` (`TEST.md` §3.1).
     - Any environment action sent (including reactions to replies such as `Enter` on `Green` or `TurnBack` after `Stopped`) updates `lastEnvActionNanos` for `QUIET_TIME`.
     - **Cars:** send `Enter` on arrival if road light is `Green`, else wait until `Green` (sending waiting cars in FIFO arrival order when `Green` arrives); on `Entered`, schedule `Leave` `car_cross` later; on `Stopped`, keep waiting for next `Green`.
     - **Boats:** send `Arrive` on arrival; oldest arrival still at approach (file order breaks ties) is **first boat waiting**; while signal is `Green`, first waiting boat with no planned `Pass` schedules `Pass` at `max(greenTime, becameFirstTime) + boat_enter` unless it saw `Red` since last `Green` or turned back (a boat becomes first waiting when arriving at a clear approach as in `S21`, when the previous first boat leaves via `Passed`, or when the previous first boat leaves via `TurnBack` as in `S20`); `Red` or that boat's `TurnBack` cancels a *planned* `Pass` and sends nothing; an *in-flight* `Pass` is not recalled — `TurnBack` waits for `Passed`/`Stopped`; on `Passed`, cancel any planned `TurnBack`, schedule `Leave` `boat_pass` later, and promote next boat at approach; on `Stopped`, keep boat at approach and keep any planned `TurnBack`; on `TurnBack` of the first waiting boat, promote the next boat at the approach (which plans a `Pass` if the signal is still `Green`, `S20`).
     - **Termination:** ends cleanly when no planned action and no in-flight `Enter`/`Pass` remain AND `elapsedNanos - max(lastLoggedNanos, lastEnvActionNanos)` >= `(QUIET_TIME / speed) * RunContext.FINE_PER_MS` (with both timestamps initialized to `0` at run start; note: cars waiting at red or boats waiting at red with no plan/in-flight are NOT planned actions, so fault scenarios `S12`–`S15`, `S18`–`S19` finish cleanly). Fails if `elapsedNanos` exceeds `((lastScenarioTime + RUN_LIMIT) / speed) * RunContext.FINE_PER_MS`, where `lastScenarioTime` is the max of all car arrival, boat arrival, and boat turn-back times (`0` if none). Calls `bridge.stop()`.
     - **Log conversion:** converts each logged entry back to bridge time via `(elapsedFine * speed) / RunContext.FINE_PER_MS` (multiplying before integer division, truncating toward zero) and multiplies `StartTimer(ms)` durations back by `speed`.
  3. **`BridgeTest.java` (`everyScenarioFile`):**
     - `SPEED = 10`, `RACE_RUNS = 10`, paths `../scenarios`, `../scenariocheck/scenariocheck.py`, `target/scenarios`, `target/scenarios-pending`, `target/scenarios-judged`.
     - `PENDING` set initially containing all 19 scenario names (`s1_main` through `s21_arrives_at_green`, excluding withdrawn `S4`/`S6`), validated against `../scenarios`.
     - Supports `-DallScenarios=true` (and `ALL_SCENARIOS=1` env var) to judge every scenario regardless of `PENDING`.
     - Clears all three `target/scenarios*` directories at start (prevents stale-log failures in `scenariocheck`).
     - Runs every scenario sequentially (10 runs writing `<name>.run<k>.actual.txt` when `.expected.txt` has an `or` line; 1 run writing `<name>.actual.txt` otherwise), filtering out `isReceivedCopy()` entries and formatting `# <t> ms`. Fails if any run hits `RUN_LIMIT`.
     - Copies non-pending `.expected.txt` files to `target/scenarios-judged` and invokes `python3 -I ../scenariocheck/scenariocheck.py target/scenarios-judged target/scenarios` (honoring `PYTHON` env var) at the end of `everyScenarioFile()` **whenever `judgeAll` is set or at least one scenario is not in `PENDING`** (`scenariocheck.py` exits 2 when given an empty expected-logs directory; while every scenario is still in `PENDING` in J-2/J-3, print a clear message and skip `scenariocheck`).
  4. **Unit tests (`ScenarioTest`):** parser tests (including `barrier_travel > BARRIER_TIME` and `span_travel > SPAN_TIME`), timestamp integer-conversion test (verifying truncation toward zero and no pre-truncation).
- **Verification & close-out:**
  - Run `mvn test -DallScenarios=true`: confirm all 19 scenario files parse, none hit `RUN_LIMIT`, `safetycheck` reports zero violations, and all 19 fail in `scenariocheck` at the first expected controller output (`Out(River, Request)` for 18 scenarios, and `Out(River, Signal(Green))` for `S3`, whose expected log starts with `...`).
  - Run `mvn verify` with the committed `PENDING` list: passes cleanly.
  - Write `agent-log/` entry; commit on the stacked branch; submit/update stacked PR (`gh stack submit --auto` + `gh pr edit`); verify with `finishsession.py`.

---

### Step 3 — Ticket J-3: Add Java CI Job to `.github/workflows/ci.yml`

- **Role:** `test driver`
- **Branch & stack base:** `feat/<#>-java-ci` stacked on `J-2` (`gh stack add feat/<#>-java-ci`)
- **Blocked by:** Ticket J-2
- **Context to read:** Ticket J-3, `.github/workflows/ci.yml`, `TEST.md` §3.2, `java/AGENTS.md`.
- **What to build:**
  1. Add a `java` job to `.github/workflows/ci.yml`:
     - `runs-on: ubuntu-latest`, `timeout-minutes: 30`
     - `actions/checkout@v4`
     - `actions/setup-java@v4` with `distribution: temurin`, `java-version: "21"`, `cache: maven`, `cache-dependency-path: java/pom.xml`
     - Verify `python3` is available and >= 3.8 (`ubuntu-latest` provides Python 3.10+, matching `ada-test`).
     - Run `mvn --batch-mode verify` with `working-directory: java`.
     - Upload `java/target/scenarios/` and `java/target/scenarios-pending/` with `actions/upload-artifact@v4` on `if: failure()` (`if-no-files-found: ignore`), matching the `rust` job.
- **Verification & close-out:** Run `mvn verify` locally; verify YAML validity; write `agent-log/` entry; commit on the stacked branch; submit/update stacked PR (`gh stack submit --auto` + `gh pr edit`); verify with `finishsession.py` and confirm the new `java` CI job passes on the PR.

---

### Step 4 — Ticket J-4: Controller Thread Loops, Main Scenario `S1` & `T35` Unit Test

- **Role:** `controller` (for controller thread loops and M1–M3 `onInput`); **separate `test driver` session** for `BridgeTest.java` (`PENDING` update) and `RiverControllerTest.java` (`T35` Criterion 1 unit test) per `ADR-0007` (*"no session writes both an implementation's controller and its tests"*).
- **Branch & stack base:** `feat/<#>-java-s1-main` stacked on `J-3` (`gh stack add feat/<#>-java-s1-main`)
- **Blocked by:** Ticket J-3
- **Context to read:** Ticket J-4, `AGENTS.md`, `java/AGENTS.md`, `GLOSSARY.md`, `SPEC.md` (§2.1 `J1`/`J2`, §2.2 `P1`–`P5`/`P9`/`P11`/`P13`/`P14`, §3.2 Figure 3, §3.3 M1–M3, §3.4, §3.5 `D3`/`D5`/`D11`–`D15`/`D17`–`D19`), `TEST.md` (§1 Criterion 1 & 4, §2 `S1`), `scenarios/s1_main.txt`, `scenarios/s1_main.expected.txt`, `model/LiftBridge.tla` (relevant transitions), and `java/src/main/java/liftbridge/*Controller.java`.
- **Test-first step:** In a **separate `test driver` session**, remove `s1_main` from `PENDING` in `BridgeTest.java` and add the failing `T35` unit test in `RiverControllerTest.java` (or run `mvn test -DallScenarios=true` before implementing) — verify `S1` fails in `scenariocheck` at `Out(River, Request)`.
- **What to build (`controller` session — `*Controller.java` only, no test files):**
  1. **Controller thread loops (`RoadController.run`, `RiverController.run`, `SpanController.run`):**
     - `AS3` initial state (`RoadController`: `Open`, `clear = true`, `revoked = false`; `RiverController`: `Idle`, `waiting = false`, `confirmed = true`; `SpanController`: `RoadHolds`, `requested = false`).
     - Thread loop reading bounded inbox (`<= POLL_MS`) + single timer (`SPEC.md`, D15): `StartTimer(ms)` logs `Out(..., StartTimer(ms))` first and then sets the deadline, **replacing any running deadline**; `StopTimer` logs `Out(..., StopTimer)` and **clears any active deadline so a stopped timer never fires**; when `Timeout` fires, clears the active deadline before logging `In(..., Timeout)` and calling `onInput` (so firing a timeout never emits `StopTimer`). Logs `In(...)` on receive and `Out(...)` before send, executes all `Out` variants (including `StartTimer`, `StopTimer`, `Alarm`, `Request`, `Release`, `Revoke`, `Granted`), and continues to drain/log messages in `Fault` until `context.stopped()`.
  2. **M1 (`RoadController.onInput`):** `T1` (`SpanOccupied -> clear = false`), `T2` (`SpanClear -> clear = true`) in `Open` (and `Closing`/`Closed`/`Reopening`/`MinOpen`), `T3` (`Open -> Closing: Revoke / Light(Red), Barriers(Down), StartTimer(barrierTime)`), `T4` (`Closing -> Closed: BarriersDown [clear] / StopTimer, Release`), `T7` (`Closed -> Reopening: Granted / Barriers(Up), StartTimer(barrierTime)`), `T8` (`Reopening -> MinOpen: BarriersUp / StopTimer, Light(Green), StartTimer(roadMinOpen)`), `T33` (`MinOpen -> Open: Timeout [not revoked]`).
  3. **M2 (`RiverController.onInput`):** `T9` (`Idle -> Waiting: ApproachOccupied / waiting = true, Request`), `T10` (`Waiting -> Entering: Granted / Signal(Green), StartTimer(boatGiveUp)`), `T11` (`Entering -> Passing: ChannelOccupied / Signal(Red), StopTimer, confirmed = false`), `T23` (`ApproachClear -> waiting = false` in all states), `T36` (`Passing: SignalRed -> confirmed = true`), `T12` (`Passing -> boatWaits: ChannelClear [confirmed]` — no `!waiting` guard and no `Release` on `T12` itself), `T25` (`boatWaits -> Idle: [not waiting] / Release`; `T24` for `[waiting]` is added in J-7), and `T35` (`Passing -> Confirming: ChannelClear [not confirmed]`).
  4. **M3 (`SpanController.onInput`):** `T13` (`RoadHolds -> Revoking: Request / Revoke`), `T14` (`Revoking -> Raising: Release(Road) / Motor(Raise), StartTimer(spanTime)`), `T15` (`Raising -> RiverHolds: Raised / StopTimer, Granted(River)`), `T16` (`RiverHolds -> Lowering: Release(River) / Motor(Lower), StartTimer(spanTime)`), `T17` (`Lowering -> RoadHolds: Down [not requested] / StopTimer, Granted(Road)`).
- **Separate `test driver` session (`ADR-0007` — tests only, no controller edits):**
  1. **Mandatory Criterion 1 unit test (`RiverControllerTest`):** deterministic test on `RiverController.onInput` verifying `T35` (`Passing`, `confirmed = false`, `ChannelClear` -> `Confirming`, no outputs) (`Verifies: T35, P13`).
  2. Keep `s1_main` removed from `PENDING` in `BridgeTest.java` so `scenariocheck` now judges `S1` on every `mvn verify`.
- **Verification & close-out:** `mvn verify` passes (with `scenariocheck` printing `ok s1_main.actual.txt`); perform Criterion 4 design-conformance review of M1–M3 transitions implemented so far; write an `agent-log/` entry for each single-role session; commit on the stacked branch; submit/update stacked PR (`gh stack submit --auto` + `gh pr edit`); verify with `finishsession.py`.

---

### Step 5 — Ticket J-5: Boat Give-Up (`S2`)

- **Role:** `controller` (for `RiverController.onInput`); **separate `test driver` session** for `BridgeTest.java` (`PENDING`) and `RiverControllerTest.java` unit tests (`ADR-0007`).
- **Branch & stack base:** `feat/<#>-java-s2-give-up` stacked on `J-4` (`gh stack add feat/<#>-java-s2-give-up`)
- **Blocked by:** Ticket J-4
- **Context to read:** Ticket J-5, `AGENTS.md`, `java/AGENTS.md`, `GLOSSARY.md`, `SPEC.md` (§2.1 `E1`, §2.2 `P4`/`P6`/`P13`, §3.3 M2, §3.5 `D16`), `TEST.md` (§2 `S2`), `scenarios/s2_give_up.txt`, `scenarios/s2_give_up.expected.txt`, `java/src/main/java/liftbridge/RiverController.java`.
- **Test-first step:** In a separate `test driver` session, remove `s2_give_up` from `PENDING` (or run `mvn test -DallScenarios=true`) — confirm `S2` fails at `Out(River, Signal(Red))` after `In(River, Timeout)`.
- **What to build (`controller` session — `RiverController.java` only):**
  1. **M2 (`RiverController.onInput`):**
     - `T18`: `Entering -> Confirming: Timeout / Signal(Red), confirmed = false` (no timer runs in `Confirming`).
     - `T20`: `Confirming -> boatWaits: SignalRed / confirmed = true` (unguarded), feeding into the same `boatWaits` choice (`T25`: `boatWaits -> Idle: [not waiting] / Release`; `T24`: `boatWaits -> Waiting: [waiting] / Request, Release` is added in J-7).
- **Separate `test driver` session (`ADR-0007` — tests only):**
  1. Keep `s2_give_up` removed from `PENDING` and add unit tests for `T18` and `T20` on `RiverController.onInput` (including verifying `T35` followed by `T20` releases the span).
- **Verification & close-out:** `mvn verify` passes (`S1`, `S2` judged green); Criterion 4 review of M2; write an `agent-log/` entry for each single-role session; commit on the stacked branch; submit/update stacked PR (`gh stack submit --auto` + `gh pr edit`); verify with `finishsession.py`.

---

### Step 6 — Ticket J-6: Cars on the Span When the Road Closes (`S5`, `S16`)

- **Role:** `controller` (for `RoadController.onInput`); **separate `test driver` session** for `BridgeTest.java` (`PENDING`) and `RoadControllerTest.java` unit tests (`ADR-0007`).
- **Branch & stack base:** `feat/<#>-java-s5-s16-car-span` stacked on `J-5` (`gh stack add feat/<#>-java-s5-s16-car-span`)
- **Blocked by:** Ticket J-5
- **Context to read:** Ticket J-6, `AGENTS.md`, `java/AGENTS.md`, `GLOSSARY.md`, `SPEC.md` (§2.1 `A1`/`A3`, §2.2 `P1`/`P4`/`P9`/`P14`, §2.4 `AS4`/`C8`, §3.3 M1, §3.5 `D11`/`D21`), `TEST.md` (§2 `S5`, `S16`), `scenarios/s5_car_stays.*`, `scenarios/s16_road_traffic.*`, `java/src/main/java/liftbridge/RoadController.java`.
- **Test-first step:** In a separate `test driver` session, remove `s5_car_stays` and `s16_road_traffic` from `PENDING` (or run `mvn test -DallScenarios=true`) — confirm `S5` fails when a car is still on the span at `BarriersDown` (`T5`/`T6`), while `S16` verifies `T1`/`T2` in `Closing` and `MinOpen` (where car 2 drives off before `BarriersDown`, taking `T2` + `T4`).
- **What to build (`controller` session — `RoadController.java` only):**
  1. **M1 (`RoadController.onInput`):**
     - `T5`: `Closing -> WaitingClear: BarriersDown [!clear] / StopTimer`.
     - `T6`: `WaitingClear -> Closed: SpanClear / clear = true, Release`.
     - Verify sneak paths in `WaitingClear`: `SpanOccupied` and all other messages are ignored (`D14`).
     - Verify `T1`/`T2` work in `Open`, `Closing`, `Closed`, `Reopening`, and `MinOpen` (so a car driving off the far end during `Closing` sets `clear = true` before `BarriersDown` for `S16`).
- **Separate `test driver` session (`ADR-0007` — tests only):**
  1. Keep `s5_car_stays` and `s16_road_traffic` removed from `PENDING` and add unit tests for `T5`, `T6`, and `WaitingClear` sneak paths on `RoadController.onInput`.
- **Verification & close-out:** `mvn verify` passes (`S5`, `S16` judged green); Criterion 4 review of M1; write an `agent-log/` entry for each single-role session; commit on the stacked branch; submit/update stacked PR (`gh stack submit --auto` + `gh pr edit`); verify with `finishsession.py`.

---

### Step 7 — Ticket J-7: Contention Between Boats & Road Minimum Open Time (`S7`–`S11`, `S17`, `S21`)

- **Role:** `controller` (for M1–M3 `onInput`); **separate `test driver` session** for `BridgeTest.java` (`PENDING`) and M1–M3 controller unit tests (`ADR-0007`).
- **Branch & stack base:** `feat/<#>-java-contention` stacked on `J-6` (`gh stack add feat/<#>-java-contention`)
- **Blocked by:** Ticket J-6
- **Context to read:** Ticket J-7, `AGENTS.md`, `java/AGENTS.md`, `GLOSSARY.md`, `SPEC.md` (§2.1 `A2`, §2.2 `P2`/`P5`/`P6`/`P8`/`P9`/`P13`/`P14`, §3.3 M1–M3, §3.5 `D7`/`D17`/`D18`/`D20`), `TEST.md` (§2 `S7`–`S11`, `S17`, `S21`), `scenarios/s7_*` through `s11_*`, `s17_*`, `s21_*`, and the three `*Controller.java` files.
- **Test-first step:** In a separate `test driver` session, remove `s7_two_boats`, `s8_stays_after_give_up`, `s9_arrives_lowering`, `s10_arrives_min_open`, `s11_arrives_reopening`, `s17_two_boats_approach`, `s21_arrives_at_green` from `PENDING` (or run `mvn test -DallScenarios=true`) — confirm `S7`–`S11` and `S17` fail as expected on missing contention/`MinOpen` transitions (note `S21` exercises `T22` in `Entering` before `T23` clears `waiting`, so verify `T22` directly via unit tests in the `test driver` session as well).
- **What to build (`controller` session — `*Controller.java` only):**
  1. **M2 (`RiverController.onInput`):**
     - `T22`: `ApproachOccupied -> waiting = true` in `Waiting`, `Entering`, `Passing`, and `Confirming`.
     - `T24`: from `boatWaits` (reached by `T12` and `T20`) when `[waiting]` -> `Waiting` emitting `[Request, Release]` in that exact order (`D20`!).
  2. **M3 (`SpanController.onInput`):**
     - `T30`: `Request -> requested = true` in `RiverHolds` and `Lowering`.
     - `T34`: `Lowering -> Revoking: Down [requested] / StopTimer, Revoke, Granted(Road), requested = false` — `Revoke` strictly before `Granted(Road)` (`D20`!).
  3. **M1 (`RoadController.onInput`):**
     - `T31`: `Revoke -> revoked = true` in `Closed`, `Reopening`, and `MinOpen`.
     - `T32`: `MinOpen -> Closing: Timeout [revoked] / revoked = false, Light(Red), Barriers(Down), StartTimer(barrierTime)`.
- **Separate `test driver` session (`ADR-0007` — tests only):**
  1. Keep the 7 contention scenarios removed from `PENDING` and add unit tests checking `T22` (sets `waiting = true` without sending `Request` in `Waiting`, `Entering`, `Passing`, `Confirming`), output ordering for `T24` (`Request` before `Release`) and `T34` (`Revoke` before `Granted(Road)`), and `T30`/`T31`/`T32`.
- **Verification & close-out:** `mvn verify` passes (all 7 contention scenarios judged green); Criterion 4 review of M1–M3; write an `agent-log/` entry for each single-role session; commit on the stacked branch; submit/update stacked PR (`gh stack submit --auto` + `gh pr edit`); verify with `finishsession.py`.

---

### Step 8 — Ticket J-8: Faults — Stuck or Late Barriers and Span (`S12`–`S15`, `S18`, `S19`)

- **Role:** `controller` (for M1 & M3 `onInput`); **separate `test driver` session** for `BridgeTest.java` (`PENDING`) and fault unit tests (`ADR-0007`).
- **Branch & stack base:** `feat/<#>-java-faults` stacked on `J-7` (`gh stack add feat/<#>-java-faults`)
- **Blocked by:** Ticket J-7
- **Context to read:** Ticket J-8, `AGENTS.md`, `java/AGENTS.md`, `GLOSSARY.md`, `SPEC.md` (§2.1 `E2`/`E3`, §2.2 `P4`/`P5`/`P8`/`P11`/`P12`, §3.3 M1 & M3, §3.5 `D6`/`D14`/`D19`, `X9`), `TEST.md` (§2 `S12`–`S15`, `S18`, `S19`), `scenarios/s12_*` through `s15_*`, `s18_*`, `s19_*`, `RoadController.java`, `SpanController.java`.
- **Test-first step:** In a separate `test driver` session, remove `s12_barriers_stuck_down`, `s13_barriers_stuck_up`, `s14_span_stuck_raising`, `s15_span_stuck_lowering`, `s18_late_barriers_confirm`, `s19_late_span_confirm` from `PENDING` (or run `mvn test -DallScenarios=true`) — confirm they fail at `Out(Road, Alarm)` / `Out(Span, Alarm)`.
- **What to build (`controller` session — `RoadController.java` and `SpanController.java` only):**
  1. **M1 (`RoadController.onInput`):**
     - `T26`: `Closing -> Fault: Timeout / Alarm` (no `StopTimer` — the timer has already fired).
     - `T27`: `Reopening -> Fault: Timeout / Alarm` (no `StopTimer`).
     - In `Fault`: every `RoadIn` message is ignored (returns `Fault`, no outputs), while the thread loop continues draining and logging incoming messages until `context.stopped()` (`D6`, `D14`, `P12`).
  2. **M3 (`SpanController.onInput`):**
     - `T28`: `Raising -> Fault: Timeout / Alarm` (no `StopTimer`).
     - `T29`: `Lowering -> Fault: Timeout / Alarm` (no `StopTimer`).
     - In `Fault`: every `SpanIn` message is ignored (returns `Fault`, no outputs), while the thread loop continues draining and logging incoming messages until `context.stopped()` (`D6`, `D14`, `P12`).
- **Separate `test driver` session (`ADR-0007` — tests only):**
  1. Keep the 6 fault scenarios removed from `PENDING` and add unit tests verifying `T26`–`T29` and that `Fault` ignores every possible `RoadIn`/`SpanIn` input (including late `BarriersDown`/`BarriersUp`/`Raised`/`Down`, `Revoke`, `Request`, `SpanClear`).
- **Verification & close-out:** `mvn verify` passes (all 6 fault scenarios judged green); Criterion 4 review of M1 & M3; write an `agent-log/` entry for each single-role session; commit on the stacked branch; submit/update stacked PR (`gh stack submit --auto` + `gh pr edit`); verify with `finishsession.py`.

---

### Step 9 — Ticket J-9: Give-Up Race `S3` (10 Runs), Combined Stress `S20`, `T19` Unit Test & Final Cutover

- **Role:** `controller` (for `T19` in `RiverController.onInput` and full Criterion 4 audit); **separate `test driver` session** for `RiverControllerTest`/`RoadControllerTest`/`SpanControllerTest`, `BridgeTest.java` cutover, and docs (`ADR-0007`).
- **Branch & stack base:** `feat/<#>-java-s3-s20-cutover` stacked on `J-8` (`gh stack add feat/<#>-java-s3-s20-cutover`)
- **Blocked by:** Ticket J-8
- **Context to read:** Ticket J-9, `AGENTS.md`, `java/AGENTS.md`, `GLOSSARY.md`, `SPEC.md` (§2.1 `E1`, §3.3 M1–M3), `TEST.md` (§1 Criteria 1–4, §2 `S3` & `S20`, §3.2–§3.3), `model/LiftBridge.tla`, `scenarios/s3_give_up_race.*`, `scenarios/s20_combined_stress.*`, `RiverController.java`, `BridgeTest.java`.
- **Test-first step:** In a **separate `test driver` session**, write the deterministic `T19` unit test in `RiverControllerTest` and remove `s3_give_up_race` and `s20_combined_stress` from `PENDING`, then run `mvn test` — confirm the `T19` unit test fails before implementing `T19` (and check `S3`/`S20`).
- **What to build (`controller` session — `*Controller.java` only):**
  1. **M2 (`RiverController.onInput`):**
     - `T19`: `Confirming -> Passing: ChannelOccupied` with **no outputs** (no `StopTimer` — no timer runs in `Confirming`; `confirmed` stays `false` until `SignalRed` arrives via `T36` or `T35` + `T20`).
  2. **Full Criterion 4 design-conformance audit:**
     - Review every state and every transition of `RoadController`, `RiverController`, and `SpanController` line by line against `SPEC.md` §3.3 (Figures 4–6) and `model/LiftBridge.tla`: guards, output order, state variable updates, next state, `Implements: Tn` comments, and every sneak path (ignored message).
- **Separate `test driver` session (`ADR-0007` — tests & cutover docs only):**
  1. **Mandatory Criterion 1 unit test (`RiverControllerTest`):**
     - Deterministic test on `RiverController.onInput` verifying `T19` (`Confirming`, `confirmed = false`, `ChannelOccupied` -> `Passing`, `confirmed = false`, empty outputs) (`Verifies: T19, E1, P2, P13`), plus full transition + sneak-path unit tests across M1, M2, and M3.
  2. **Final `scenariocheck` cutover (`BridgeTest.java`, `java/AGENTS.md`, `java/README.md`, root `README.md`):**
     - Remove `PENDING`, `target/scenarios-pending`, `target/scenarios-judged`, and `-DallScenarios` staging so `BridgeTest.everyScenarioFile()` writes all actual logs to `target/scenarios/` and calls `python3 -I ../scenariocheck/scenariocheck.py ../scenarios target/scenarios` directly (honoring the `PYTHON` env var, defaulting to `python3`, `TEST.md` §3.2).
     - Update `java/AGENTS.md` and `java/README.md` to remove the temporary pending-list documentation, and add a `### Java (\`java/\`)` section to the root `README.md` (matching `ada/` and `rust/`).
- **Verification & close-out:** `mvn verify` passes from `java/` with all 19 scenarios judged (`S3` running 10 times with alternative tally printed, zero `safetycheck` violations, zero compiler warnings, zero SpotBugs `Low` findings); write an `agent-log/` entry for each single-role session; commit on the stacked branch; submit/update stacked PR (`gh stack submit --auto` + `gh pr edit`); verify with `finishsession.py`.

---

### Step 10 — Final Wrap-Up & Team Deliverables Check (Human-Led)

- **Role:** Human review (or a separate documentation-only session for drafting `AGENT_LOG.md`).
- **Blocked by:** Full PR stack (`J-1`–`J-9`) reviewed and merged on `main`.
- **Checklist:**
  1. Pull `main` and run `mvn verify` in `java/` one final time; confirm GitHub Actions CI (`safetycheck`, `tlc`, `java`, and any other implementation jobs) is completely green on `main`.
  2. Run the coalescing prompt in `AGENT_LOG.md` for Week 4 (covering all `java/` agent-log entries) and review/edit the draft by hand.
  3. Verify **at least two corrected or rejected agent entries** are listed under `### Diogo Ferreira` in `AGENT_LOG.md` (`docs/assignment/brief.md` §7). Whenever you catch an agent mistake during Steps 1–9 (e.g., a SpotBugs violation, a test-driver reply-draining bug, a missing sneak-path check, a wrong glossary term, or a timer-ordering bug), record it honestly in `Where it was wrong` / `Caught by` / `Harness fix`!
  4. Write Diogo's personal reflection section in `RETROSPECTIVE.md` (written by a human, short per `RETROSPECTIVE.md` and `docs/assignment/brief.md` §5, covering what worked, agent mistakes caught, and lessons learned).

---

## 4. Copy-Paste Prompts for Isolated Agent Sessions

Use these short prompts when starting each fresh agent context:

### Prompt for Step 0 (Creating GitHub Issues)
> Read `AGENTS.md`, `GLOSSARY.md`, `docs/agents/issue-tracker.md`, `docs/agents/stacked-prs.md`, `docs/agents/triage-labels.md`, and `java/implementation-plan.md`. Execute **Step 0** of `java/implementation-plan.md` (no bridge role — planning only, write no code): create the parent "Java implementation" issue and sub-issues J-1 through J-9 with single-role headers, `ready-for-agent` labels, dedicated branch + stacked PR base specifications (`main` ← `J-1` ← … ← `J-9` via `gh stack`), full traceability/acceptance criteria, and linear native GitHub `blocked_by` edges. Then, on a fresh branch from `origin/main`, write and commit the session's `agent-log/` entry and run `python3 finishsession/finishsession.py`.

### Prompt for `test driver` Sessions (J-1, J-2, J-3, and test-side work for J-4–J-9)
> Implement the `test driver` part of `#<issue>` as **test driver**. Read `AGENTS.md`, `GLOSSARY.md`, `docs/agents/stacked-prs.md`, `java/AGENTS.md`, `java/implementation-plan.md` (the section for this ticket), and the GitHub issue `#<issue>` (`gh issue view <issue>`), plus only the `SPEC.md`/`TEST.md` sections cited in the issue. Create or check out this issue's stacked branch (`gh stack init --base main <branch>` for J-1, or `gh stack add <branch>` from the previous branch before the first commit). Stay strictly inside the `test driver` role (`ADR-0007`: do not implement controller thread loops or M1–M3 `onInput` decision logic; only edit scaffold/runtime/fake-hardware/driver/CI/test files). Make **small incremental commits** on the stacked branch as you go (even if later commits revise earlier files), rather than one large commit. Run `mvn verify` from `java/`, write and commit the session's `agent-log/` entry, submit/update the stacked PR with `gh stack submit --auto` and `gh pr edit` (`Closes #<issue>`, assignee `@me`, reviewers `Alef-Keuffer,artmear`), and verify with `python3 finishsession/finishsession.py`.

### Prompt for `controller` Sessions (J-4 through J-9)
> Implement the `controller` part of `#<issue>` as **controller**. Read `AGENTS.md`, `GLOSSARY.md`, `docs/agents/stacked-prs.md`, `java/AGENTS.md`, `java/implementation-plan.md` (the section for this ticket), and the GitHub issue `#<issue>` (`gh issue view <issue>`), plus only the `SPEC.md`/`TEST.md` sections, `model/LiftBridge.tla` transitions, and scenario files cited in the issue. Check out the previous ticket's branch and create (or continue on) this issue's stacked branch (`gh stack add <branch>` before the first commit). Stay strictly inside the `controller` role (`ADR-0007`: edit only `RoadController.java`, `RiverController.java`, and `SpanController.java` — never write or edit unit tests, `BridgeTest.java`, or `scenarios/*.expected.txt` in a `controller` session; verify test-first via `mvn test -DallScenarios=true` or against tests prepared in a separate `test driver` session). Make **small incremental commits** on the stacked branch as you go (even if later commits revise earlier files), rather than one large commit. After implementing, run `mvn verify` from `java/`, perform a line-by-line Criterion 4 design-conformance review against `SPEC.md` §3.3 and `model/LiftBridge.tla`, write and commit the session's `agent-log/` entry, submit/update the stacked PR with `gh stack submit --auto` and `gh pr edit` (`Closes #<issue>`, assignee `@me`, reviewers `Alef-Keuffer,artmear`), and verify with `python3 finishsession/finishsession.py`.

---

## 5. Java File Layout (`SPEC.md` §3.4 Mapping)

```text
java/
├── .gitignore
├── AGENTS.md
├── README.md
├── implementation-plan.md
├── pom.xml
├── src/
│   ├── main/java/liftbridge/
│   │   ├── Bridge.java            # System wiring: 8 ArrayBlockingQueues, 6 OS threads, stop()
│   │   ├── Messages.java          # All SPEC.md §3.1 messages, replies, Entry & 42 log strings
│   │   ├── RiverController.java   # Active object M2: pure onInput() + thread run()
│   │   ├── RiverHardware.java     # Fake river hardware thread (approach/channel counts, SignalRed)
│   │   ├── RoadController.java    # Active object M1: pure onInput() + thread run()
│   │   ├── RoadHardware.java      # Fake road hardware thread (car count, due-time barrier)
│   │   ├── RunContext.java        # Shared clock (System.nanoTime), locked trace, stop flag, queue/timer helpers
│   │   ├── SpanController.java    # Active object M3: pure onInput() + thread run()
│   │   ├── SpanHardware.java      # Fake span hardware thread (due-time span movement)
│   │   └── Timing.java            # SPEC.md §2.2 required time constants + speed-scaled Timing
│   └── test/java/liftbridge/
│       ├── BridgeTest.java        # Single system test: runs all scenarios + scenariocheck
│       ├── HardwareTest.java      # 3 mandatory TEST.md Criterion 1 fake-hardware unit tests
│       ├── MessagesTest.java      # Verifies all 42 SPEC.md §3.1 log strings & isReceivedCopy()
│       ├── RiverControllerTest.java # T19, T35 (Criterion 1) + M2 decision-function unit tests
│       ├── RoadControllerTest.java  # M1 decision-function & sneak-path unit tests
│       ├── Scenario.java          # Scenario file parser (TEST.md §3.1)
│       ├── ScenarioRunner.java    # Single-thread test driver (TEST.md §3.1 & §3.4)
│       ├── ScenarioTest.java      # Parser & timestamp-conversion unit tests
│       ├── SpanControllerTest.java  # M3 decision-function & sneak-path unit tests
│       └── TimingTest.java        # Derived timing constants & faster() unit tests
└── target/
    └── scenarios/                 # Actual logs written by BridgeTest, judged by scenariocheck
```

---

## 6. Java-Specific Architecture Rules & Known Pitfalls

These rules are already in `java/AGENTS.md` (expanded with the package layout and build workflow in Ticket J-1) and must be verified in every review:

### Forbidden in `java/`
- **No virtual threads, `ExecutorService`, or async tasks:** use dedicated OS threads (`new Thread(runnable, name)`), as required by `docs/assignment/brief.md` §4.
- **No unbounded queues:** every queue is `new ArrayBlockingQueue<>(RunContext.QUEUE)` with `QUEUE = 16` (`C1`). Never use `LinkedBlockingQueue` or `ConcurrentLinkedQueue`.
- **No shared mutable state** outside `RunContext` and the 8 bounded queues (`C1`, `D1`).
- **No I/O, threads, sleeping, or clock reads** inside `RoadController.onInput`, `RiverController.onInput`, or `SpanController.onInput` (`D5`).
- **No `null` as a message** (`ArrayBlockingQueue` rejects `null` anyway; use `Optional` or explicit enums/records for state/returns).
- **No caught-and-ignored exceptions** (including `InterruptedException`: restore `Thread.currentThread().interrupt()` and exit cleanly if stopped, or fail the run).
- **No external libraries** beyond the Java 21 standard library and JUnit 5 (`C3`).
- **No safety checker in Java** (`ADR-0008`): `BridgeTest` invokes `../scenariocheck/scenariocheck.py`, which runs both `tracecheck` and `safetycheck`.

### Pitfalls Learned from Spec & Rust Review (Avoid Repeating!)
1. **Clock monotonicity & log ordering (`SPEC.md` §3.4):** Always read `System.nanoTime()` **inside** the `synchronized` block in `RunContext.log(...)`. Never use `System.currentTimeMillis()`.
2. **Timer ordering (`TEST.md` §3.4):** Always log `Out(..., StartTimer(ms))` **before** setting the deadline (`System.nanoTime() + ms * 1_000_000L`) so no timer ever fires earlier than an `after` bound.
3. **Sub-millisecond hardware due times:** Store barrier and span travel due times in nanoseconds (`System.nanoTime() + travelMs * 1_000_000L`), not truncated milliseconds, so confirmations never arrive 1 ms early.
4. **Integer timestamp scaling (`TEST.md` §3.4):** Compute `bridgeMs = (elapsedFine * speed) / FINE_PER_MS` using `long` arithmetic (multiply first, then integer-divide truncating toward zero; never round, never pre-truncate to real ms). Scenario times not divisible by `speed` use integer division (`time / speed`), never throwing.
5. **Drain ALL replies before EVERY action (`TEST.md` §3.1):** In `ScenarioRunner`, loop draining both road and river reply queues until *both* are empty before firing any scheduled/planned action, so a reply arriving on one side while processing the other is never missed.
6. **`QUIET_TIME` tracking:** Any environment action sent as a reaction to a reply (e.g., `Enter` on `Green`, `TurnBack` after `Stopped`) counts as an environment action and must update `lastEnvAction` for `QUIET_TIME`.
7. **Stale actual logs:** Always delete and recreate `target/scenarios/` (and `target/scenarios-pending/`, `target/scenarios-judged/` while `PENDING` exists) at the start of `BridgeTest.everyScenarioFile()`, because `scenariocheck` fails on any stray `*.actual.txt` with no matching expected log.
8. **SpotBugs at `Low` threshold (`mvn verify`):**
   - Prefer immutable `record`s, `enum`s, sealed interfaces, and `List.copyOf(...)` to avoid `EI_EXPOSE_REP` / `EI_EXPOSE_REP2` defensive-copy findings.
   - Always specify `StandardCharsets.UTF_8` for file I/O and subprocess stream reading (`DM_DEFAULT_ENCODING`).
   - Never start threads inside a constructor (`SC_START_IN_CTOR`); start them in `Bridge.start(...)`.
   - Always inspect the boolean return value of `BlockingQueue.offer(...)` (`RV_RETURN_VALUE_IGNORED`).
9. **Watch for airlock two-door assumptions (`AGENTS.md`):** If referencing `reference/airlock/java/`, remember the lift bridge is asymmetric (road holds span at rest, `Revoke` protocol, two distinct traffic types, reply queues for cars/boats, and no in-language safety checker). Log every copied/adapted piece in the session's `agent-log/` entry.
