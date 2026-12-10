# Lift bridge controller: specification

This document specifies the context, requirements and design of a lift bridge controller, independently of the programming language. A test plan is provided in [TEST.md](TEST.md). Three implementations share them, in Rust, Java and Ada/SPARK ([ADR-0007](docs/adr/0007-three-implementations-one-owner-each.md)). The vocabulary is in [GLOSSARY.md](GLOSSARY.md), and the history of the decisions in [docs/adr/](docs/adr/) and [docs/grilling/](docs/grilling/); this document always shows the current state. To facilitate cross reference and traceability (including from code), every item has an id: J journeys, A and E flows, P properties, C constraints, AS assumptions, X exclusions, T transitions, D decisions; TEST.md adds S scenarios.


## 1. Context

A lift bridge carries a road over a canal. Its span is shared: cars need it down, and boats need it raised. The controller lets cars cross while the span is down and the road is open, and gives the span to the river when a boat waits: it closes the road, raises the span, lets a boat pass, lowers the span and reopens the road. At rest the span is down, the road is open and the boat signal is red.

The controller is made of three components (D2, D3):

- the **road controller**, in charge of the road side;
- the **river controller**, in charge of the river side;
- the **span controller**, which owns the span: it alone moves it, and it decides whether the road or the river is the holder.

Their sensors and actuators:

| Component | Sensors | Actuators |
|---|---|---|
| Road controller | the barriers' confirmation (up, down); the sensor that tells whether the span is clear of cars | the road light (green or red); the barriers (up or down); the alarm |
| River controller | the boat signal's confirmation (red); the approach sensor, which tells whether the approach is clear of boats; the sensor that tells whether the channel is clear of boats | the boat signal (green or red) |
| Span controller | the span's position sensors (down, raised) | the span motor (raise, lower); the alarm |

A component that commanded a movement (the barriers or the span) and saw no confirmation in time, `BARRIER_TIME` for the barriers and `SPAN_TIME` for the span, enters a fault and raises the alarm (E2, E3, D6, D19).

The users are the cars on the road and the boats on the canal. They see the road light and the barriers, and the boat signal; they never talk to the controller directly, only through its sensors.


## 2. Requirements

### 2.1 Functional requirements

The users' journeys (J1, J2, …) and the alternative and exception flows that can happen in them (A1, E1, …), each with what the controller does. They say what happens; section 2.2 says within what limits.

#### Users' journeys

| # | Journey |
|---|---|
| J1 | A car crosses the bridge at rest: the road light is green and the barriers are up, and the car drives over the span. The controller does nothing but note that the span is occupied, then clear. |
| J2 | A boat gets an opening: it waits at the approach; the road closes, the span rises and the boat signal turns green; the boat enters the channel, and the signal turns red behind it; once the boat has left the channel, the span lowers and the road reopens (Figure 1, section 2.3). |

#### Alternative and exception flows

| # | Flow | What the controller does |
|---|---|---|
| A1 | A car is still on the span when the barriers are down (J2). | The road controller gives the span back only once the span is clear. A car that stays on the span keeps the road from giving it back, and the boat waits as long as the car stays (P4). |
| A2 | A boat arrives at the approach during an opening, or after one has ended but before the road has been open `ROAD_MIN_OPEN` again (J2). | The controller aims for one boat per opening (D7, D12), so when a boat already awaits or uses the current opening, the new boat waits: the river notes that a boat waits (`waiting`, T22), and sends `Request` for the next opening as soon as it gives the span back, or at once if it has already given it back (T9). The span controller keeps a `Request` that comes while the river holds the span or it lowers, and the road keeps the `Revoke` that follows until it has been open `ROAD_MIN_OPEN`; then the road closes for the next opening (P8, P9, D18). However, if the boat that asked for the opening turned back and left the approach clear before the signal turned green or during the green, a boat that reaches that clear approach while that opening's green is still to come or on is served by that opening (T22, then T11; S21), not the next one; if the give-up time ends first, it is still at the approach at `Release`, and P8 serves it. If the boat has left the approach before the river gives the span back, the river asks for nothing. |
| A3 | A car passes the road light just before it turns red (J2). | The road light stands at the entry end of the span, on the line of the barrier and the start of the span sensor's zone, so the car is on the span at once, and seen there. The barrier goes down at once after the red. The road hardware is one thread with one FIFO queue to the road controller (AS10), so the car's `SpanOccupied` reaches the road before the `BarriersDown` that follows the red, and the road gives the span back only once the car has left (A1, D11; [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md), [ADR-0013](docs/adr/0013-cars-from-one-direction.md)). |
| E1 | No boat enters the channel within the give-up time, `BOAT_GIVE_UP`, after the boat signal turns green (J2): the boat is slow, or has turned back (`ApproachClear`, which cancels no `Request`: section 3.3). | The river controller turns the boat signal red (`Signal(Red)`) and waits for the boat signal's confirmation (`SignalRed`) over the river hardware's FIFO queue before trusting the channel clear (AS11, D16). If `SignalRed` arrives with no boat having entered the channel, the river gives the span back (P13); the span lowers and the road reopens, and the opening ends with no boat passing (P6). If a boat entered the channel before `SignalRed` (T19), it passes as in J2: the river gives the span back once the channel is clear and `SignalRed` has arrived (P2, P13), and the road reopens as after any opening (P5). Either way, a boat still waiting at the approach when the opening ends gets the next one (A2, P8). |
| E2 | The barriers do not confirm that they are down within `BARRIER_TIME` of the road controller's `Barriers(Down)`, or up within `BARRIER_TIME` of its `Barriers(Up)` (J2): they are broken or blocked. | The road controller enters a fault: it raises the alarm, keeps the span, and ignores every message until restart (P11, P12, D6, X9). If the barriers were going down, the road never gives the span back: the span does not rise, and the boat waits at the approach. If they were going up, the road light stays red, and cars wait at it; the span controller's next `Revoke` goes unanswered, so a boat waiting for the next opening waits too. |
| E3 | The span does not confirm that it is raised within `SPAN_TIME` of the span controller's `Motor(Raise)`, or down within `SPAN_TIME` of its `Motor(Lower)` (J2): it is broken or blocked. | The span controller enters a fault: it raises the alarm, keeps the span, and ignores every message until restart (P11, P12, D6, X9). Neither side is granted the span, so the road stays closed and the boat signal red. If the span was rising, the boat waits at the approach; if it was lowering, cars wait at the road light, and the river's `Request` for the next opening goes unanswered, so a boat waiting for the next opening waits too. |

### 2.2 Non-functional requirements: temporal properties

The temporal properties (P1 to P14, with P7 and P10 withdrawn), written in structured EARS form (`ALWAYS` for safety invariants, `WHEN ... -> WITHIN ...` for bounded responses, and `IF ... THEN ... NEVER ...` for robustness), each with the hazard it guards against and its times as named values. The log lines they name are those of section 3.1. P1, P2 and P3 read the span's position from the log: down at rest, then set by each of the four span messages, whatever the position before it: rising after `Out(Span, Motor(Raise))`, raised after `In(Span, Raised)`, lowering after `Out(Span, Motor(Lower))` and down after `In(Span, Down)`. No other message, `Out(Span, Alarm)` included, changes it.

#### Temporal properties

| # | Kind | Property | Hazard if violated |
|---|---|---|---|
| P1 | safety | ALWAYS when the span's position is not down (from each span message other than `In(Span, Down)` to the next `In(Span, Down)`), the last road light command is `Out(Road, Light(Red))`, the barriers are confirmed down (`In(Road, BarriersDown)` with no `Out(Road, Barriers(Up))` since), and the span is clear (every `In(Road, SpanOccupied)` has been followed by an `In(Road, SpanClear)`). | a car is on a moving span, or drives onto a raised one (severe) |
| P2 | safety | ALWAYS when the channel is occupied (after `In(River, ChannelOccupied)` with no `In(River, ChannelClear)` since), the span's position is raised (`Inv_P2`, `Inv_Phys_P2`). | the span comes down on a boat (severe) |
| P3 | safety | ALWAYS when the boat signal is green (from each `Out(River, Signal(Green))` to the next `Out(River, Signal(Red))`), the span's position is raised. | a boat sails into a span that is down or moving (severe) |
| P4 | bounded response | WHEN `In(River, ApproachOccupied)` WHILE the road is open and has been for at least `ROAD_MIN_OPEN` (since the start, AS3, or `ROAD_MIN_OPEN` after the last `Out(Road, Light(Green))` with no `Out(Road, Light(Red))` since) -> WITHIN `BOAT_WAIT_LIMIT` = 30 s: `Out(River, Signal(Green))` (even if the boat has turned back since: the river has already sent `Request`, which nothing cancels), UNLESS a car stays on the span longer than `CROSSING_TIME` (AS4, A1) or an `Out(Road, Alarm)` or `Out(Span, Alarm)` comes before the green (because the barriers did not go down or the span did not rise in this opening, or the span did not lower or the barriers did not go up in an earlier one, and the faulted controller keeps the span; E2, E3, D6). The worst case: a car passed the road light just as it turned red, so it is on the span (A3) and leaves it within `CROSSING_TIME`; the barrier goes down (`BARRIER_TIME`); the road gives the span back at the later of the two; then the span rises (`SPAN_TIME`). | a boat waits for ever at the approach (medium) |
| P5 | bounded response | WHEN `In(River, ChannelClear)` -> WITHIN `ROAD_REOPEN_LIMIT` = 25 s: `Out(Road, Light(Green))`, UNLESS the boat signal confirms its last red (the `In(River, SignalRed)` that follows the last `Out(River, Signal(Red))`) only after that `ChannelClear` (T35): the bound then counts from that `In(River, SignalRed)`, and there is no bound if it never comes (X11); or an `Out(Span, Alarm)` or `Out(Road, Alarm)` comes first (E2, E3, D6). The span lowers (`SPAN_TIME`), then the barrier rises (`BARRIER_TIME`). | cars wait for ever at a closed road (medium) |
| P6 | bounded response | WHEN `Out(River, Signal(Green))` -> WITHIN `BOAT_GIVE_UP` = 20 s: `Out(River, Signal(Red))`. If no boat has entered the channel by then (E1), WHEN `Out(River, Signal(Red))` -> WITHIN `ROAD_REOPEN_LIMIT` = 25 s: `Out(Road, Light(Green))`, UNLESS a boat enters the channel before `In(River, SignalRed)` (T19; P5 then applies once it has left); or the boat signal confirms that red later: the bound then counts from that `In(River, SignalRed)`, and there is no bound if it never comes (X11); or an `Out(Span, Alarm)` or `Out(Road, Alarm)` comes first (E2, E3, D6). The span lowers (`SPAN_TIME`), then the barrier rises (`BARRIER_TIME`). | the road stays closed for ever for a boat that never enters the channel (medium) |
| P7 | — | Withdrawn ([ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md)). | — |
| P8 | bounded response | WHEN `Out(River, Release)` WHILE the approach is occupied (its last `In(River, ApproachOccupied)` or `In(River, ApproachClear)` was `ApproachOccupied`), OR WHEN an `In(River, ApproachOccupied)` comes after an `Out(River, Release)` and before the road has been open `ROAD_MIN_OPEN` after it (before `ROAD_MIN_OPEN` after the first `Out(Road, Light(Green))` that follows that `Out(River, Release)`) -> WITHIN `NEXT_BOAT_LIMIT` = 85 s of that `Out(River, Release)`: `Out(River, Signal(Green))`, UNLESS a car stays on the span longer than `CROSSING_TIME` (AS4, A1) or an `Out(Span, Alarm)` or `Out(Road, Alarm)` comes before the green (because the span did not lower or the barriers did not go up after that `Out(River, Release)`, or the barriers did not go down or the span did not rise in the next opening; E2, E3, D6). The span lowers and the road reopens (`ROAD_REOPEN_LIMIT`), the road keeps its minimum open time (`ROAD_MIN_OPEN`, P9, D18), then the next opening takes at most `BOAT_WAIT_LIMIT`, as in P4. | a boat that arrived during an opening, or stayed after a give-up, waits for ever at the approach (medium) |
| P9 | safety | ALWAYS between any `Out(Road, Light(Green))` and the next `Out(Road, Light(Red))`, at least `ROAD_MIN_OPEN` = 30 s elapses (no `Out(Road, Light(Red))` comes within `ROAD_MIN_OPEN` of the `Out(Road, Light(Green))` before it). The road keeps its minimum open time itself (T8, T32, D18). | cars wait for ever at a closed road while boats keep coming (medium) |
| P10 | — | Withdrawn ([ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). | — |
| P11 | robustness | IF `Out(Road, Barriers(Down))` or `Out(Road, Barriers(Up))` receives no `In(Road, BarriersDown)` or `In(Road, BarriersUp)` within `BARRIER_TIME` = 5 s, THEN `Out(Road, Alarm)` at `BARRIER_TIME` after it; IF `Out(Span, Motor(Raise))` or `Out(Span, Motor(Lower))` receives no `In(Span, Raised)` or `In(Span, Down)` within `SPAN_TIME` = 20 s, THEN `Out(Span, Alarm)` at `SPAN_TIME` after it; NEVER emit an alarm otherwise, and log and ignore any confirmation that comes later (D14). Working barriers and a working span confirm within those times (AS5), so they never raise it (E2, E3, D19). | stuck barriers or a stuck span block the bridge with no warning, or a false alarm stops it for nothing (medium) |
| P12 | safety | ALWAYS after an `Out(Road, Alarm)`, the road controller sends nothing more (no `Out(Road, …)`), and after an `Out(Span, Alarm)`, the span controller sends nothing more (no `Out(Span, …)`), until restart (D6, X9). | a controller whose barriers or span are stuck goes on as if they had moved: the road gives the span back with the barriers not down, or turns the road light green with them not up; the span controller grants the span while it is neither down nor raised (severe) |
| P13 | safety | ALWAYS every `Out(River, Release)` is preceded by an `In(River, SignalRed)` that follows the last `Out(River, Signal(Red))`, both since the last `Out(River, Signal(Green))` or `Out(River, Release)` (or the start of the log) ([ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md)). | the river gives the span back before the boat signal is red, or on an earlier opening's confirmation, so the span lowers while a boat can still enter the channel, or a duplicate release sends the span down early (severe) |
| P14 | safety | ALWAYS when the road light is green (at rest, or after `Out(Road, Light(Green))` with no `Out(Road, Light(Red))` since), the barriers are confirmed up (at rest, or after `In(Road, BarriersUp)` with no `Out(Road, Barriers(Down))` or `Out(Road, Barriers(Up))` since), covering both `Light(Green)` on T8 and `Barriers(Down)` on T3 and T32 (`Inv_P14`, D13, [ADR-0012](docs/adr/0012-tla-model-and-safety-only-checker.md)). | cars see a green road light while the barrier is moving or down (medium) |

The required times of P4 to P6, P8, P9 and P11, and the times they are built from, which are assumptions on the environment (AS4, AS5):

| Name | Value | Meaning |
|---|---|---|
| `BARRIER_TIME` | 5 s | the most the working barriers take to go down or up (AS5); also the road controller's timeout for that movement: barriers not confirmed by then are a fault (P11, D19) |
| `SPAN_TIME` | 20 s | the most a working span takes to rise or lower (AS5); also the span controller's timeout for that movement: a span not confirmed by then is a fault (P11, D19) |
| `CROSSING_TIME` | 10 s | the most a car takes to cross the span once on it (AS4) |
| `BOAT_WAIT_LIMIT` | 30 s | `max(BARRIER_TIME, CROSSING_TIME) + SPAN_TIME` (P4) |
| `ROAD_REOPEN_LIMIT` | 25 s | `SPAN_TIME + BARRIER_TIME` (P5, P6) |
| `BOAT_GIVE_UP` | 20 s | the give-up time: the most the boat signal stays green with no boat entering the channel (E1, P6) |
| `CHANNEL_CLEARANCE` | — | Withdrawn ([ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md)). |
| `GIVE_UP_REOPEN_LIMIT` | — | Withdrawn ([ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md)). |
| `ROAD_MIN_OPEN` | 30 s | the minimum open time: the least the road stays open between two openings; also the road controller's timer in `MinOpen` (P9, D18) |
| `NEXT_BOAT_LIMIT` | 85 s | `ROAD_REOPEN_LIMIT + ROAD_MIN_OPEN + BOAT_WAIT_LIMIT` (P8) |

All are temporal properties: statements about the valid traces of events over time, checkable on the event logs. P1 to P3, P9 and P12 to P14 are safety properties (nothing bad ever happens), checked over each whole log (D10, and by TLC in [`model/LiftBridge.tla`](model/LiftBridge.tla)); P4 to P6 and P8 are bounded responses (something good happens within a time limit), each of which a fault (E2, E3) — or, for P5 and P6, an unconfirmed boat signal (X11) — may affect; P11 is a robustness property, the controller's response to a device that breaks. The time a message takes between threads is left out of the bounds: the tests allow for it (TEST.md, `SLACK`). P1 is stronger than the brief's "the span never moves while a barrier is open or a car is on it": it also forbids reopening the road while the span is raised. The protocol by which the span is shared, which makes P1 to P3 and P13 to P14 hold, is part of the design (section 3.1).

### 2.3 Main journey, as the users see it

```mermaid
sequenceDiagram
    actor C as car
    participant R as road light and barriers
    participant S as boat signal
    actor B as boat
    Note over R,S: at rest: road open, span down, boat signal red
    C->>R: crosses the span (J1)
    B->>S: arrives at the approach
    R->>C: red
    R->>C: barriers down
    Note over R,S: the span rises (within BOAT_WAIT_LIMIT = 30 s, P4)
    S->>B: green
    B->>S: enters the channel
    S->>B: red
    B->>S: leaves the channel
    Note over R,S: the span lowers (P2)
    R->>C: barriers up, green (within ROAD_REOPEN_LIMIT = 25 s, P5)
```
**Figure 1.** *UML sequence diagram of the main journey, J1 then J2, as the users see it: a car crosses at rest, then a boat gets an opening. Section 3.2 adds the interactions inside the controller.*

### 2.4 Constraints, assumptions and exclusions

Constraints, on the solution:

| # | Constraint |
|---|---|
| C1 | Each component (road controller, river controller, span controller) runs on its own thread, with one bounded, blocking inbox of capacity `QUEUE` >= 16; they share nothing but the queues and the run context: the event log, the clock and the stop flag (D1, section 3.4). The road and river hardware reply to the test driver through two more bounded queues of capacity `QUEUE`, eight queues in all (section 3.4). |
| C2 | The hardware is faked by threads, behind the same queues that the software of real devices would use, polling their inboxes at most every `POLL` and checking the stop flag on every wake (D4, section 3.4). |
| C3 | The code uses only the standard library of its language and a test framework, unless an ADR records another library (such as SPARKlib in [ADR-0014](docs/adr/0014-ada-implementation-is-spark-throughout.md)). |
| C4 | One barrier stands at the entry end of the span: one command (`Barriers(Down)` / `Barriers(Up)`) moves it, and one confirmation (`BarriersDown` / `BarriersUp`) says it has arrived ([ADR-0013](docs/adr/0013-cars-from-one-direction.md)). |
| C5 | The road light is green or red only: there is no amber. |
| C6 | One sensor says whether the span is clear of cars. |
| C7 | Boats come from one side only: one approach, one boat signal and one channel sensor (D7). |
| C8 | Cars come from one direction only: one entry, one road light, one barrier and one span sensor, with the far end as exit only (D21, [ADR-0013](docs/adr/0013-cars-from-one-direction.md)). |

Assumptions, on the environment and runtime ordering (no `safety` assumption is a timing bound, [ADR-0012](docs/adr/0012-tla-model-and-safety-only-checker.md)):

| ID | Scope | Contract | Checked in |
|---|---|---|---|
| AS1 | safety | Cars obey the road light: no car passes it while it is red. | `CarEnter` in [`model/LiftBridge.tla`](model/LiftBridge.tla); road hardware `Enter` check in [TEST.md](TEST.md), section 3.1 |
| AS2 | safety | Boats obey the boat signal: no boat passes the boat signal while it is red. | `BoatPass` in [`model/LiftBridge.tla`](model/LiftBridge.tla); river hardware `Pass` check in [TEST.md](TEST.md), section 3.1 |
| AS3 | initial | The system starts at rest: the span is down, the road is open (road light green, barrier up), the boat signal is red, no car is on the span, no boat is in the channel, and no boat is at the approach; offline restoration to this state before restart after a fault (X9) is outside the model, and a `boat N at 0` line is an arrival at 0 ms after this initial state. | `Init` (`waiting = FALSE`, `spanCars = 0`, `approachBoats = 0`, `channelBoats = 0`) in [`model/LiftBridge.tla`](model/LiftBridge.tla); test driver startup in [TEST.md](TEST.md), section 3.1 |
| AS4 | liveness | A car on the span eventually leaves it, and within `CROSSING_TIME` = 10 s for response bounds to hold; a car that stays longer (broken down, stopped) is allowed, and then no bound on a boat's wait (P4, P8) holds, while P1–P3, P9 and P12–P14 still hold. | `[]<>(spanCars = 0)` in `Prop_WaitingBoatGetsGreen`, `Prop_RiverRequestServed` and `Prop_RoadReopens` in [`model/LiftBridge.tla`](model/LiftBridge.tla); `CAR_CROSS` / `car_cross` in [TEST.md](TEST.md) |
| AS5 | liveness | Working barriers confirm within `BARRIER_TIME` = 5 s and a working span confirms within `SPAN_TIME` = 20 s; a movement not confirmed by then is a fault (E2, E3, D19). | `WF_vars(HwBarriersFinish)` and `WF_vars(HwSpanFinish)` in [`model/LiftBridge.tla`](model/LiftBridge.tla); `BARRIER_TRAVEL` / `SPAN_TRAVEL` in [TEST.md](TEST.md) |
| AS6 | — | Withdrawn ([ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md)). | — |
| AS7 | — | Withdrawn ([ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). | — |
| AS8 | liveness | A boat in the channel eventually leaves it; a boat that stays in the channel keeps the span raised and the road closed with no alarm and no bound on road reopening (P5, P6), while P1–P3, P9 and P12–P14 still hold. | `[]<>(channelBoats = 0)` in `Prop_RoadReopens`, `Prop_WaitingBoatGetsGreen` and `Prop_RiverRequestServed` in [`model/LiftBridge.tla`](model/LiftBridge.tla); `BOAT_PASS` / `boat_pass` in [TEST.md](TEST.md) |
| AS9 | liveness | A boat at the approach eventually passes in an opening or turns back. | Required for returning to rest; not checked in the model |
| AS10 | safety | Road hardware single-thread FIFO ordering: the road hardware is one thread with one FIFO queue to the road controller, and the road light stands at the entry end on the line of the start of the span sensor's zone, so a car seen on the span before the barrier confirms down is delivered (`SpanOccupied`) before `BarriersDown` (A3, D11, [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md), [ADR-0013](docs/adr/0013-cars-from-one-direction.md)). | Single-thread `HwRoadProcess` / `CarEnter` / `HwBarriersFinish` FIFO `roadInbox` in [`model/LiftBridge.tla`](model/LiftBridge.tla) |
| AS11 | safety | River hardware single-thread FIFO ordering: the river hardware is one thread with one FIFO queue to the river controller, and the boat signal stands at the start of the channel sensor's zone, so a boat passing the signal before `Signal(Red)` takes effect is delivered (`ApproachClear`, then `ChannelOccupied`) before `SignalRed`; the river hardware sends `ApproachClear` only when no other boat waits at the approach (D17, [ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md)). | Single-thread `HwRiverProcess` / `BoatPass` FIFO `riverInbox` in [`model/LiftBridge.tla`](model/LiftBridge.tla) |
| AS12 | safety | Bounded inbox FIFO ordering: every bounded inbox delivers messages from one sender in the order sent, so multi-message steps (`T3`, `T32`, `T24`, `T34`) arrive in cause order (C1, D20, X12). | `Seq` inboxes (`Append` / `\o` / `Head` / `Tail`) in [`model/LiftBridge.tla`](model/LiftBridge.tla) |

If a boat stays at the approach without passing or turning back (`AS9`), the bridge starts another opening each time the road has been open `ROAD_MIN_OPEN`, never returns to rest, and a boat behind it is not served, since boats pass in the order they arrive ([TEST.md](TEST.md), section 3.1), while P1–P3, P9 and P12–P14 still hold.

Exclusions, left out of this model:

| # | Exclusion |
|---|---|
| X1 | An operator, or a manual mode. |
| X2 | Priority for emergency cars (ambulances, fire engines). |
| X3 | Pedestrians and cyclists. |
| X4 | Detecting a boat's height: every boat needs the span raised. |
| X5 | Weather. |
| X6 | Partial raises: the span is either down or raised once it stops. |
| X7 | Cars breaking through the entry barrier (a car already on the span driving off the far end while the barrier is down is not breaking through; A1, S5, S16, C8). |
| X8 | Boats from the other side of the bridge (C7). |
| X9 | Resetting a fault: it lasts until restart, and offline physical restoration to the rest state (AS3) before restart is outside the model (D6). |
| X10 | The barrier striking a car: a car that passed the road light just before it turned red may be under the barrier as it starts down, and real barriers stop on an obstruction (A3, [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). |
| X11 | A boat signal that fails to turn red, or to confirm a red (`SignalRed`): the river keeps the span raised and the road closed, with no alarm and no bound; P5 and P6 then have no bound, and P4 and P8 never start so a boat arriving meanwhile is not served either (`model/LiftBridge.tla` assumes a working signal via `WF_vars(HwRiverProcess)`, so `Prop_RoadReopens` does not cover X11; [ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md)). |
| X12 | Sensor faults, road-light and alarm hardware faults, and lost, duplicated or reordered messages: only stuck barrier and span movements are faults (E2, E3). |
| X13 | Cars from the other direction (C8), as X8 does for boats ([ADR-0013](docs/adr/0013-cars-from-one-direction.md)). |
| X14 | Motor and barrier emergency-stop (power cut or hardware safety interlock) on fault: `Alarm` itself is warning-only (section 3.1). |

**Road-closing simplification and fault scope.** The road light has no amber (`C5`), and the barrier starts down at once after `Light(Red)` (`T3`, `T32`, [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)), while cars obey the red light (`AS1`) and barrier strike or obstruction is excluded (`X10`): under this simplification, `P1` still holds unconditionally because any car that passed just before the red is already on the span and delays `Release` (`A3`, `A1`, `D11`). Only stuck barrier and span movements (`E2`, `E3`) enter `Fault` and raise `Alarm`; an unconfirmed boat signal (`X11`), sensor/road-light/alarm/message faults (`X12`), or stalled traffic (`AS4`, `AS8`, `AS9`) either lie outside the model (`X12`) or keep the bridge safe with no alarm and no liveness bound (`P1`–`P3`, `P9` and `P12`–`P14` still hold), and offline restoration to `AS3` before restart (`X9`) is outside the model while `X1` excludes an operator during operation.


## 3. Design

### 3.1 Structure

The system at runtime is described by a communication diagram (Figure 2): each box is an active object (`name : Class`) with its own thread and inbox, sharing no memory with the others (D1); each line is a link between two objects, labelled with the messages it carries and their direction (↓ from the upper object to the lower one, ↑ the other way). A line is not a queue: each object has one inbox, one bounded queue that receives the messages of all its links, in the order they arrive. The dashed objects are the environment: the cars and the boats, played by the test driver. The order of the messages is in the sequence diagram of section 3.2 and in the state machines of section 3.3.

```mermaid
flowchart TB
    car((car))
    boat((boat))
    hwRoad["road hardware : RoadHardware (fake)"]
    hwRiver["river hardware : RiverHardware (fake)"]
    road["road controller : RoadController"]
    river["river controller : RiverController"]
    span["span controller : SpanController"]
    hwSpan["span hardware : SpanHardware (fake)"]
    car ---|"Enter, Leave ↓\n↑ Green, Red, Entered, Stopped"| hwRoad
    boat ---|"Arrive, Pass, TurnBack, Leave ↓\n↑ Green, Red, Passed, Stopped"| hwRiver
    hwRoad ---|"SpanOccupied, SpanClear, BarriersDown, BarriersUp ↓\n↑ Light, Barriers, Alarm"| road
    hwRiver ---|"ApproachOccupied, ApproachClear, ChannelOccupied, ChannelClear, SignalRed ↓\n↑ Signal"| river
    road ---|"Release ↓\n↑ Revoke, Granted"| span
    river ---|"Request, Release ↓\n↑ Granted"| span
    span ---|"Motor, Alarm ↓\n↑ Raised, Down"| hwSpan
    classDef env stroke-dasharray: 5 5
    class car,boat env
```
**Figure 2.** *UML communication diagram (adapted) of the active objects at runtime and the messages they exchange, with each other and with the cars and boats.*

The table below lists every message of the journeys and flows of section 2.1, with how it appears in the event log: the expected logs of TEST.md are written in this form. The log is written by the three controllers: each logs every message it receives (`In(<controller>, …)`) and every message it sends (`Out(<controller>, …)`), where `<controller>` is `Road`, `River` or `Span`. A message between the hardware and a controller is thus logged once. A message between two controllers is logged twice, by its sender and by its receiver; the actual log written for tracecheck keeps only the sent copy (`Out(River, Request)`, `Out(Span, Granted(River))`), and the received copies, marked "received copy" below, are left out of it, as in the airlock. A message is logged before it is sent and after it is received, so the log puts each message after its cause. Messages between the environment and the hardware are not logged: the log is the controller's view, and each has a counterpart in it (a car entering the span arrives as `SpanOccupied`; the lights are the controllers' commands).

#### Messages

| Message | From → to | Meaning | In the log |
|---|---|---|---|
| `Enter`, `Leave` | car → road hardware | a car tries to drive onto the span (accepted only while the road light is green, AS1); it drives off the far end of the span | not logged |
| `Green`, `Red` | road hardware → car | the road light turns green or red | not logged |
| `Entered`, `Stopped` | road hardware → car | outcome of an `Enter`: the car entered the span (road light was green), or stopped at a red road light | not logged |
| `Arrive`, `TurnBack` | boat → river hardware | a boat reaches the approach; a boat at the approach turns back (valid regardless of the boat signal) | not logged |
| `Pass`, `Leave` | boat → river hardware | a boat at the approach tries to pass the boat signal (accepted only while the signal is green, AS2, leaving the approach and entering the channel in one step); it leaves the channel | not logged |
| `Green`, `Red` | river hardware → boat | the boat signal turns green or red | not logged |
| `Passed`, `Stopped` | river hardware → boat | outcome of a `Pass`: the boat passed the boat signal (signal was green), or stopped at a red boat signal | not logged |
| `SpanOccupied`, `SpanClear` | road hardware → road controller | the span's car sensor: the first car has driven onto the span; the last car has driven off it | `In(Road, SpanOccupied)`, `In(Road, SpanClear)` |
| `BarriersDown`, `BarriersUp` | road hardware → road controller | the barriers' confirmation: down; up | `In(Road, BarriersDown)`, `In(Road, BarriersUp)` |
| `Light(Red)`, `Light(Green)` | road controller → road hardware | set the road light | `Out(Road, Light(Red))`, `Out(Road, Light(Green))` |
| `Barriers(Down)`, `Barriers(Up)` | road controller → road hardware | start moving the barrier | `Out(Road, Barriers(Down))`, `Out(Road, Barriers(Up))` |
| `Alarm` | road controller → road hardware | sound the alarm: the barriers did not confirm in time (E2) | `Out(Road, Alarm)` |
| `ApproachOccupied`, `ApproachClear` | river hardware → river controller | the approach sensor: the first boat has arrived at the approach; the last boat has left it, by passing the boat signal or by turning back | `In(River, ApproachOccupied)`, `In(River, ApproachClear)` |
| `ChannelOccupied`, `ChannelClear` | river hardware → river controller | the channel sensor: the first boat has entered the channel; the last boat has left it | `In(River, ChannelOccupied)`, `In(River, ChannelClear)` |
| `SignalRed` | river hardware → river controller | the boat signal's confirmation: red (sent after every `Signal(Red)`, [ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md)) | `In(River, SignalRed)` |
| `Signal(Green)`, `Signal(Red)` | river controller → river hardware | set the boat signal | `Out(River, Signal(Green))`, `Out(River, Signal(Red))` |
| `Motor(Raise)`, `Motor(Lower)` | span controller → span hardware | start moving the span | `Out(Span, Motor(Raise))`, `Out(Span, Motor(Lower))` |
| `Raised`, `Down` | span hardware → span controller | the span's position sensors: raised; down | `In(Span, Raised)`, `In(Span, Down)` |
| `Alarm` | span controller → span hardware | sound the alarm: the span did not confirm in time (E3) | `Out(Span, Alarm)` |
| `Request` | river controller → span controller | the river asks for the span | `Out(River, Request)`; received copy `In(Span, Request)` |
| `Revoke` | span controller → road controller | the span controller asks the road to give the span back | `Out(Span, Revoke)`; received copy `In(Road, Revoke)` |
| `Release` | road or river controller → span controller | the holder gives the span back | `Out(Road, Release)`, `Out(River, Release)`; received copies `In(Span, Release(Road))`, `In(Span, Release(River))` |
| `Granted` | span controller → road or river controller | that side now holds the span | `Out(Span, Granted(River))`, `Out(Span, Granted(Road))`; received copies `In(River, Granted)`, `In(Road, Granted)` |
| `StartTimer(ms)`, `StopTimer` | a controller → itself | set its timer to `ms` from now, replacing any running one; stop it (D15) | `Out(Road, StartTimer(5000))`, `Out(River, StartTimer(20000))`, `Out(Span, StartTimer(20000))`, `Out(River, StopTimer)` |
| `Timeout` | a controller's timer → that controller | the timer has run out | `In(Road, Timeout)`, `In(River, Timeout)`, `In(Span, Timeout)` |

The three controllers make the controller. The shared resource is the span, owned by the span controller, which alone moves it (D2). The right to use it is held by one side at a time, the holder, through a lock protocol (D3):

- **At rest** the road is the holder, with no message needed: the span is down, the road is open and the boat signal is red.
- **Request.** When a boat waits, the river controller sends `Request`. The span controller sends `Revoke` to the road, at once if the road holds the span, or once the span is down if the river holds it or it is lowering (D18).
- **Release by the road.** The road controller closes the road (road light red, then at once barriers down: A3) and sends `Release` once the barriers are confirmed down and the span is clear (D11). Only then does the span controller raise the span.
- **Granted to the river.** Once the span is confirmed raised, the span controller sends `Granted` to the river controller, which turns the boat signal green. The signal turns red as soon as `ChannelOccupied` reaches the river controller (D12).
- **Release by the river.** The river controller sends `Release` once the channel is clear and the boat signal has confirmed its last red (`SignalRed`; P2, P13). Only then does the span controller lower the span. If a boat waits, the river asks again at once: it sends `Request` just before that `Release`, and the span controller keeps it (D18, D20).
- **Granted to the road.** Once the span is confirmed down, the span controller sends `Granted` to the road controller, which raises the barrier and, once it is confirmed up, turns the road light green (D13, P14). If the span controller kept a `Request`, it sends `Revoke` just before that `Granted` (D20). The road then stays open at least `ROAD_MIN_OPEN`, and keeps a `Revoke` that comes before that time ends (P9, D18).
- **Fault.** The road controller times each movement of the barrier with `BARRIER_TIME`, and the span controller each movement of the span with `SPAN_TIME` (D19). A movement not confirmed by then is a fault: the controller raises the alarm, keeps the span, sends nothing more, and its thread keeps running until the stop flag, receiving, logging and ignoring every incoming message (E2, E3, D6, D14, C1) so senders never block on a full inbox (`S12`, `S13`). No message tells the other components: they wait for a `Release`, a `Granted` or an answer to their `Request` that never comes.

Each side uses the span only while it holds it, and gives it back only once its own side is safe: the road closed and the span clear, or the channel clear with the boat signal confirmed red. The span moves only between a `Release` and the next `Granted`, so P1 to P3, P13 and P14 hold as long as every component follows the protocol; the state machines (section 3.3) specify it in full, and the tests check it (TEST.md, criterion 4).

Each side's hardware is part of the system (D4). Here it is a fake: one thread for each of the road, the river and the span, standing for both the device's software and the device itself. The software of real devices would replace it behind the same queues, and nothing else would change. Each hardware thread waits on its bounded inbox with a timeout at most `POLL` and checks the stop flag on every wake (C2, section 3.4), so `stop()` cannot block on a waiting inbox. A barrier or span movement is a due time, not a blocking wait: while the barrier or the span moves, `hwRoad` and `hwSpan` keep reading their inboxes (car actions and controller commands) and send the confirmation (`BarriersDown`, `BarriersUp`, `Raised`, `Down`) once `barrier_travel` or `span_travel` has passed (`HwBarriersFinish`, `HwSpanFinish` in `model/LiftBridge.tla`), so a car that leaves the span during `Closing` is reported (`SpanClear`) before `BarriersDown` (`S16`). Both `hwRoad` and `hwSpan` treat `Alarm` as warning-only and do not cancel an in-flight movement: a late `BarriersDown`, `BarriersUp`, `Raised` or `Down` is still delivered, logged and ignored (`P11`, `P12`, `D14`, `S18`, `S19`; `Alarm` leaves movement state unchanged in `model/LiftBridge.tla`). The road hardware counts the cars on the span, so that its sensor says `SpanOccupied` when the first one enters and `SpanClear` when the last one leaves (including driving off the far end while the barrier is down, C8, D21). It is one thread with one inbox and one FIFO queue to the road controller (AS10), so its messages reach the road in the order it sends them: a car seen on the span before the barrier is down is reported (`SpanOccupied`) before `BarriersDown` (A3, [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). On `Enter`, it checks its own road light state (AS1): if the road light is green, it increments the span car count (sending `SpanOccupied` if it was 0) and replies `Entered`; if the road light is red, it leaves the count unchanged, sends nothing to the road controller, and replies `Stopped`. The river hardware counts the boats at the approach and in the channel in the same way, and has no `Alarm`. The approach ends at the boat signal and the channel starts there (AS2, [ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md)), so on `Pass` it checks its own boat signal state: if the boat signal is green, it decrements the approach count (sending `ApproachClear` if it reaches 0), increments the channel count (sending `ChannelOccupied` if it was 0), and replies `Passed` in one step — so `ApproachClear`, if no other boat waits, is always sent before `ChannelOccupied` (D17); if the boat signal is red, it leaves both counts unchanged, sends nothing to the river controller, and replies `Stopped`. On `Leave`, it decrements the channel count and sends `ChannelClear` only when the count reaches 0; on `TurnBack`, it decrements the approach count (sending `ApproachClear` if it reaches 0) regardless of the boat signal. On `Signal(Red)`, it sets the boat signal red and sends `SignalRed` to the river controller. Because the river hardware is one thread with one FIFO queue to the river controller (AS11), it sends any `ApproachClear` and `ChannelOccupied` from a boat that passed while green before `SignalRed`. One boat per opening is what the controller aims for, not a guarantee: `T11` turns the signal red on `ChannelOccupied`, so boats arriving apart pass one per opening, and if a second boat passes while the hardware still shows green, the channel count keeps the channel occupied until every boat has left (`ChannelOccupied` from 0 to 1, `ChannelClear` back to 0), while `P13` holds `Release` until `SignalRed` (D7, D12). Because each hardware object is one thread with one FIFO inbox, `Enter` and `Pass` are ordered atomically against `Light(Red)` and `Signal(Red)`, and their replies (`Entered`/`Stopped`, `Passed`/`Stopped`, in FIFO order) keep the environment in sync with the hardware whenever an attempt races with `Red` (TEST.md, section 3.1). Note that `CarEnter` and `BoatArrive` in `model/LiftBridge.tla` throttle only on `EnvRoadCap` and `EnvRiverCap` (both 2) into controller inboxes; there are no driver-to-hardware bounded throttles in the model, and the test driver does not copy them (TEST.md, section 3.1). The alarm sounds at the bridge; cars and boats do not react to it, since they obey only the road light and the boat signal (AS1, AS2).

### 3.2 Main scenario with internal interactions (S1)

The main journey (Figure 1) with the interactions inside the controller: a car crosses at rest, then a boat gets an opening.

```mermaid
sequenceDiagram
    actor C as car
    participant HR as road hardware
    participant R as road controller
    participant S as span controller
    participant HS as span hardware
    participant V as river controller
    participant HV as river hardware
    actor B as boat
    Note left of C: t = 0 ms
    C->>HR: Enter
    HR->>R: SpanOccupied
    HR->>C: Entered
    C->>HR: Leave
    HR->>R: SpanClear
    Note right of B: t = 10 000 ms
    B->>HV: Arrive
    HV->>V: ApproachOccupied
    V->>S: Request
    S->>R: Revoke
    R->>HR: Light(Red)
    HR->>C: Red
    R->>HR: Barriers(Down)
    R->>R: StartTimer(BARRIER_TIME)
    HR->>R: BarriersDown
    R->>R: StopTimer
    Note over R: the span is clear
    R->>S: Release
    S->>HS: Motor(Raise)
    S->>S: StartTimer(SPAN_TIME)
    HS->>S: Raised
    S->>S: StopTimer
    S->>V: Granted
    V->>HV: Signal(Green)
    V->>V: StartTimer(BOAT_GIVE_UP)
    HV->>B: Green
    B->>HV: Pass
    HV->>V: ApproachClear
    HV->>V: ChannelOccupied
    HV->>B: Passed
    V->>HV: Signal(Red)
    V->>V: StopTimer
    HV->>B: Red
    HV->>V: SignalRed
    B->>HV: Leave
    HV->>V: ChannelClear
    V->>S: Release
    Note over V: no boat waits
    S->>HS: Motor(Lower)
    S->>S: StartTimer(SPAN_TIME)
    HS->>S: Down
    S->>S: StopTimer
    S->>R: Granted
    R->>HR: Barriers(Up)
    R->>R: StartTimer(BARRIER_TIME)
    HR->>R: BarriersUp
    R->>R: StopTimer
    R->>HR: Light(Green)
    R->>R: StartTimer(ROAD_MIN_OPEN)
    HR->>C: Green
    Note over R: no Revoke kept
    R->>R: Timeout
```
**Figure 3.** *UML sequence diagram of the main scenario, S1, with the interactions inside the controller. The car has left the span before the boat arrives, so the road gives the span back as soon as the barriers are down. The expected log of S1 is written from this diagram (TEST.md, section 3.1).*

Every arrow answers one received before it: the span rises because the road released it, and the boat signal turns red because the boat entered the channel. The river only notes `ApproachClear` (T23) and `SignalRed` (T36), so no arrow answers them. A note `t = …` beside the environment gives the time of its first action. Timers are self-messages, since each controller keeps its own (D15); the road and the span controller time each movement they command, and stop the timer when it is confirmed (D19). The barrier goes down at once after the road light turns red (T3, A3). No boat waits when the river gives the span back, so the river sends only `Release` and is idle again at once (T25); had one waited, the river would have sent `Request` just before `Release`, and the span controller `Revoke` just before `Granted` (T24, T34, D20). The road starts its minimum open time when it turns the road light green; no `Revoke` comes before it ends, so the road stays open (T33, D18).

### 3.3 State machines

Each controller decides with a state machine. In the code, each is a decision function: given the state and a message, it returns the next state and what to do, with no I/O, threads or clock; the controller's thread does what was decided (D5). The code can then be reviewed against the diagram, transition by transition, matching [`model/LiftBridge.tla`](model/LiftBridge.tla) (D22). Each transition is labelled with its id, then `event [guard] / actions`; the actions are sent in the order listed. Internal transitions are drawn inside their state boxes (`State : ID event / action`). An arrow into a choice carries the event and the actions done whatever the guard, if any; the transitions out of it carry the ids, the guards and their own actions. In M2, T12 and T20 keep their ids on the arrows into the choice, which both lead to. A message with no transition in the current state is ignored (D14).

#### State variables

| Machine | Variable | Type | Initial | Meaning |
|---|---|---|---|---|
| M1 | `clear` | boolean | `true` (AS3) | whether the span is clear of cars (`SpanOccupied` sets `false`, `SpanClear` sets `true`) |
| M1 | `revoked` | boolean | `false` | whether `Revoke` came in `Closed`, `Reopening` or `MinOpen` (`T31`) |
| M2 | `waiting` | boolean | `false` (AS3) | whether a boat waits at the approach (`ApproachOccupied` sets `true`, `ApproachClear` sets `false`) |
| M2 | `confirmed` | boolean | `true` | whether `SignalRed` confirmed the last `Signal(Red)` (set `false` by `T11`, `T18`; `true` by `T20`, `T36`) |
| M3 | `requested` | boolean | `false` | whether `Request` came in `RiverHolds` or `Lowering` (`T30`) |

Each controller also holds its current state (`Open`, `Idle`, `RoadHolds` at rest) and one timer running flag (`false` at rest, D15).

**M1: Road controller**

```mermaid
stateDiagram-v2
    direction LR
    state RoadController {
        state released <<choice>>
        state minOpenEnds <<choice>>
        [*] --> Open
        Open : T1 SpanOccupied / clear = false
        Open : T2 SpanClear / clear = true
        Open --> Closing: T3 Revoke / Light(Red), Barriers(Down), StartTimer(BARRIER_TIME)
        Closing : T1 SpanOccupied / clear = false
        Closing : T2 SpanClear / clear = true
        Closing --> released: BarriersDown
        released --> Closed: T4 [clear] / StopTimer, Release
        released --> WaitingClear: T5 [not clear] / StopTimer
        WaitingClear --> Closed: T6 SpanClear / clear = true, Release
        Closed : T1 SpanOccupied / clear = false
        Closed : T2 SpanClear / clear = true
        Closed : T31 Revoke / revoked = true
        Closed --> Reopening: T7 Granted / Barriers(Up), StartTimer(BARRIER_TIME)
        Reopening : T1 SpanOccupied / clear = false
        Reopening : T2 SpanClear / clear = true
        Reopening : T31 Revoke / revoked = true
        Reopening --> MinOpen: T8 BarriersUp / StopTimer, Light(Green), StartTimer(ROAD_MIN_OPEN)
        MinOpen : T1 SpanOccupied / clear = false
        MinOpen : T2 SpanClear / clear = true
        MinOpen : T31 Revoke / revoked = true
        MinOpen --> minOpenEnds: Timeout
        minOpenEnds --> Closing: T32 [revoked] / revoked = false, Light(Red), Barriers(Down), StartTimer(BARRIER_TIME)
        minOpenEnds --> Open: T33 [not revoked]
        Closing --> Fault: T26 Timeout / Alarm
        Reopening --> Fault: T27 Timeout / Alarm
    }
```
**Figure 4.** *UML state machine diagram M1, of the road controller: its transitions T1 to T8, T26, T27 and T31 to T33 (T21 is withdrawn: [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). `MinOpen` is the road open for less than its minimum open time since it reopened; `Open` is the road open for longer, or since the start; `Closed` is the road closed with the span given back; `Fault` is latched until restart (D6). Internal transitions T1, T2 and T31 are drawn inside their state boxes.*

In `WaitingClear`, `SpanClear` takes T6 instead, and `SpanOccupied` is ignored. In `Fault`, every message is ignored (D6), while the road controller thread keeps running until the stop flag, draining and logging every message (C1, D14). A car crossing at rest (J1) takes T1 then T2. The road gives the span back only once the barriers are down and the span is clear (T4 or T6, D11); a car that stays on the span keeps it in `WaitingClear` (A1).

The road light turns red and the barrier starts down in one transition, T3 ([ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). A car that passed the light just before it turned red is already on the span, since the light stands at the entry end on the line of the barrier and the start of the span sensor's zone (C8, D21), and the road hardware reports its `SpanOccupied` before the `BarriersDown` that follows, so T1 has noted it before T4 or T5 decides (A3, AS10). The road's one timer runs the barrier's movement in `Closing` and `Reopening`, and the minimum open time in `MinOpen` (D15, D18, D19). The barriers' confirmation stops the timer in `Closing` (T4, T5), and in `Reopening` T8 performs `StopTimer`, then `Light(Green)`, then `StartTimer(ROAD_MIN_OPEN)`; a `Timeout` in `Closing` or `Reopening` means that the barriers did not confirm in time, and the road enters `Fault` and raises the alarm (T26, T27, E2). A `Timeout` in `MinOpen` ends the minimum open time: if a `Revoke` came in `Closed`, `Reopening` or `MinOpen`, the road closes at once, with T3's actions (T32); otherwise it is open, and a later `Revoke` takes T3 (T33, P9). A `Timeout` in `Open`, `WaitingClear` or `Closed` comes from no running timer and cannot happen (D15). In `Fault` a `Revoke` is ignored, so a road whose barrier stuck going up keeps the span (E2).

**M2: River controller**

```mermaid
stateDiagram-v2
    direction LR
    state RiverController {
        state boatWaits <<choice>>
        [*] --> Idle
        Idle : T23 ApproachClear / waiting = false
        Idle --> Waiting: T9 ApproachOccupied / waiting = true, Request
        Waiting : T22 ApproachOccupied / waiting = true
        Waiting : T23 ApproachClear / waiting = false
        Waiting --> Entering: T10 Granted / Signal(Green), StartTimer(BOAT_GIVE_UP)
        Entering : T22 ApproachOccupied / waiting = true
        Entering : T23 ApproachClear / waiting = false
        Entering --> Passing: T11 ChannelOccupied / Signal(Red), StopTimer, confirmed = false
        Entering --> Confirming: T18 Timeout / Signal(Red), confirmed = false
        Passing : T22 ApproachOccupied / waiting = true
        Passing : T23 ApproachClear / waiting = false
        Passing : T36 SignalRed / confirmed = true
        Passing --> boatWaits: T12 ChannelClear [confirmed]
        Passing --> Confirming: T35 ChannelClear [not confirmed]
        Confirming : T22 ApproachOccupied / waiting = true
        Confirming : T23 ApproachClear / waiting = false
        Confirming --> Passing: T19 ChannelOccupied
        Confirming --> boatWaits: T20 SignalRed / confirmed = true
        boatWaits --> Waiting: T24 [waiting] / Request, Release
        boatWaits --> Idle: T25 [not waiting] / Release
    }
```
**Figure 5.** *UML state machine diagram M2, of the river controller: its transitions T9 to T12, T18 to T20, T22 to T25, T35 and T36. In `Idle` the boat signal is red and the river has not asked for the span; in `Entering` the signal is green and the channel is clear; in `Passing` at least one boat is in the channel; in `Confirming` the signal has been commanded red and the channel is clear, and the river waits for `SignalRed` before giving the span back. Internal transitions T22, T23 and T36 are drawn inside their state boxes.*

The controller aims for one boat per opening (`D7`, `D12`, section 3.1): `T11` turns the signal red on `ChannelOccupied`, and `P13` holds `Release` until `SignalRed` (`T36` or `T35` then `T20`). A boat arriving during an opening is noted by `T22`: it waits for the next opening if another boat already awaits or uses this one, or is served by this opening if the earlier boat turned back leaving the approach clear (`A2`, `S21`).

When the river gives the span back after both the channel is clear and `SignalRed` has confirmed the last red (`T12` with `[confirmed]`, or `T20`), it asks again at once if a boat waits, whether the boat arrived during the opening or stayed after a give-up (T24, P8, D18); otherwise it is idle again (T25). It sends `Request` before `Release`, the message the span controller acts on (D20). The span controller keeps the `Request` while the river still holds the span (T30), then lowers the span on the `Release`. The road keeps the `Revoke` that follows until it has been open its minimum time (T31, P9). A boat that has left the approach by then, by turning back, gets no opening (T23); one that turns back after T9 or T24 has sent `Request` still gets one, which ends at the give-up time (E1), since nothing cancels a `Request`.

If no boat enters the channel within `BOAT_GIVE_UP` of the signal turning green, the timer turns the signal red (`T18`, `confirmed = false`, E1) and enters `Confirming`, where no timer runs. Because the river hardware is one thread with one FIFO queue to the river controller (AS11), a boat that passed the signal before `Signal(Red)` took effect sends `ChannelOccupied` before `SignalRed` (D16): `T19` moves `Confirming` to `Passing` (with no `StopTimer`, as no timer runs in `Confirming`), and the river gives the span back only once the channel clears and `SignalRed` has arrived (`T36` then `T12`, or `T35` then `T20`). On the normal path too, if `ChannelClear` arrives before `SignalRed` (`[not confirmed]`), `T35` waits in `Confirming` until `T20` receives `SignalRed` and sets `confirmed = true` (P13). Otherwise no boat entered, and `SignalRed` arrives in `Confirming` (`T20`, setting `confirmed = true`) to give the span back. The channel is clear in `Entering` and `Confirming`, since no boat has entered it since the river last gave the span back, or since the start, so no separate channel variable is needed. A `Timeout` in `Idle`, `Waiting`, `Passing` or `Confirming` comes from no running timer and cannot happen (D15).

**M3: Span controller**

```mermaid
stateDiagram-v2
    direction LR
    state SpanController {
        state lowered <<choice>>
        [*] --> RoadHolds
        RoadHolds --> Revoking: T13 Request / Revoke
        Revoking --> Raising: T14 Release(Road) / Motor(Raise), StartTimer(SPAN_TIME)
        Raising --> RiverHolds: T15 Raised / StopTimer, Granted(River)
        RiverHolds : T30 Request / requested = true
        RiverHolds --> Lowering: T16 Release(River) / Motor(Lower), StartTimer(SPAN_TIME)
        Lowering : T30 Request / requested = true
        Lowering --> lowered: Down / StopTimer
        lowered --> Revoking: T34 [requested] / Revoke, Granted(Road), requested = false
        lowered --> RoadHolds: T17 [not requested] / Granted(Road)
        Raising --> Fault: T28 Timeout / Alarm
        Lowering --> Fault: T29 Timeout / Alarm
    }
```
**Figure 6.** *UML state machine diagram M3, of the span controller: its transitions T13 to T17, T28 to T30 and T34. The span is down in `RoadHolds` and `Revoking`, and raised in `RiverHolds`; it moves only in `Raising` and `Lowering` (D3). In `Fault` it is wherever it stuck, and the span controller keeps it until restart (D6). Internal transition T30 is drawn inside `RiverHolds` and `Lowering`.*

Once the span is down, the span controller grants it back to the road (T17); if it kept a `Request`, it sends `Revoke` just before the `Granted` (T34, D20). The road keeps the `Revoke` (T31), reopens on the `Granted`, and closes once it has been open its minimum time (P9, D18). Otherwise the holder is part of the state. Any other `Request` when the road does not hold the span, and a `Release` from a side that does not hold it, are ignored (D14). Correct controllers never send them, but the span controller does not rely on it.

The span controller keeps one timer, for the span's movement (D15, D19). The span's confirmation stops it (T15, and `Down` before T34 or T17); a `Timeout` in `Raising` or `Lowering` means that the span did not confirm in time, and the span controller enters `Fault` and raises the alarm (T28, T29, E3). A `Timeout` in any other state comes from no running timer and cannot happen. In `Fault`, every message is ignored (D6), while the span controller thread keeps running until the stop flag, draining and logging every message (C1, D14): a `Request` kept in `RiverHolds` or `Lowering`, or one that comes after the fault, goes unanswered.

### 3.4 Implementation modules and dependencies

Each implementation defines its language-specific file layout in `<lang>/AGENTS.md` while keeping the ten language-independent modules and dependencies of Figure 7; the test driver uses `Bridge` from outside (TEST.md, section 3.1).

```mermaid
flowchart TB
    subgraph modules [" "]
        bridge["Bridge"]
        road["RoadController"]
        river["RiverController"]
        span["SpanController"]
        hwRoad["RoadHardware"]
        hwRiver["RiverHardware"]
        hwSpan["SpanHardware"]
        ctx["RunContext"]
        bridge -.-> road
        bridge -.-> river
        bridge -.-> span
        bridge -.-> hwRoad
        bridge -.-> hwRiver
        bridge -.-> hwSpan
        bridge -.-> ctx
        road -.-> ctx
        river -.-> ctx
        span -.-> ctx
        hwRoad -.-> ctx
        hwRiver -.-> ctx
        hwSpan -.-> ctx
    end
    timing["Timing"]
    msg["Messages"]
    bridge -.-> timing
    road -.-> timing
    river -.-> timing
    span -.-> timing
    hwRoad -.-> timing
    hwSpan -.-> timing
    ctx -.-> timing
    modules -.-> msg
```
**Figure 7.** *UML-style dependency diagram of the language-independent modules of the system: a dashed arrow means "uses". Every module in the box uses `Messages`; `Bridge`, the controllers, `RoadHardware`, `SpanHardware` and `RunContext` use `Timing`.*

#### Implementation modules

| Module | Responsibility | Exposes |
|---|---|---|
| `Bridge` | Starts the system: provides the six bounded FIFO inboxes (`QUEUE` >= 16, C1) for the three controllers and three hardware threads (carrying both controller-to-controller and controller-to-hardware messages) and the two bounded reply queues (`QUEUE` >= 16) from the road hardware and from the river hardware to the test driver, eight queues in all, starts (or releases from a start gate) all six threads with `Timing`, fake-hardware travel/fault settings, and `RunContext`, and stops all six threads via `stop()` so that once `stop()` returns, no controller or hardware thread sends, receives, or logs anything more (by joining the threads, or by waiting for every thread to acknowledge the stop flag); knows nothing of the scenario. | `start(timing, hardware_config, context)`, environment endpoints (`Enter`, `Leave`, `Arrive`, `Pass`, `TurnBack`, and hardware replies), `stop()` |
| `RoadController` | Road controller active object (M1, D5, D15, D19): state (`clear`, `revoked`), single timer, pure decision function, and thread loop waiting on its bounded inbox with timeout <= `POLL`; in `Fault` keeps running, draining, logging and ignoring every message until stopped. | `State`, pure decision function, thread entry |
| `RiverController` | River controller active object (M2, D5, D15): state (`waiting`, `confirmed`), single give-up timer, pure decision function, and thread loop waiting on its bounded inbox with timeout <= `POLL`. | `State`, pure decision function, thread entry |
| `SpanController` | Span controller active object (M3, D3, D5, D15, D19): state (`requested`), single timer, pure decision function, and thread loop waiting on its bounded inbox with timeout <= `POLL`; in `Fault` keeps running, draining, logging and ignoring every message until stopped. | `State`, pure decision function, thread entry |
| `RoadHardware` | Fake road device thread (C2, D4): tracks `hwRoadLight` (`Green`), `hwBarriers` (`Up`) and span car count (`0`); checks `Enter` against `hwRoadLight` (`Entered` + `SpanOccupied` at 0 -> 1, or `Stopped`), handles `Leave` (`SpanClear` at 1 -> 0), treats `Alarm` as warning-only, and models barrier movement as a due time (`barrier_travel`, unless `stuck`) while continuing to read its inbox; polls at <= `POLL` and checks the stop flag on every wake. | travel/fault config, thread entry |
| `RiverHardware` | Fake river device thread (C2, D4): tracks `hwBoatSignal` (`Red`), approach count (`0`) and channel count (`0`); handles `Arrive` (`ApproachOccupied` at 0 -> 1), `TurnBack` (`ApproachClear` at 1 -> 0), checks `Pass` against `hwBoatSignal` (`ApproachClear` + `ChannelOccupied` at 0 -> 1 + `Passed`, or `Stopped`), handles `Leave` (`ChannelClear` at 1 -> 0), sends `SignalRed` after `Signal(Red)` (no `Alarm`); polls at <= `POLL` and checks the stop flag on every wake. | thread entry |
| `SpanHardware` | Fake span device thread (C2, D4): tracks `hwSpanPos` (`Down`); treats `Alarm` as warning-only, and models span movement as a due time (`span_travel`, unless `stuck`) while continuing to read its inbox; polls at <= `POLL` and checks the stop flag on every wake. | travel/fault config, thread entry |
| `Timing` | Named required times matching section 2.2 (`BARRIER_TIME`, `SPAN_TIME`, `CROSSING_TIME`, `BOAT_WAIT_LIMIT`, `ROAD_REOPEN_LIMIT`, `BOAT_GIVE_UP`, `ROAD_MIN_OPEN`, `NEXT_BOAT_LIMIT`), and `speed`-scaled instances built by the test driver (D9, TEST.md section 3.4). | spec timing constants, scaled timing builder |
| `RunContext` | Shared per-run context (C1, D8): holds the locked event log, the monotonic clock, the stop flag, and queue/poll constants (`QUEUE` >= 16, `POLL` <= 2 ms real time). The monotonic clock is read **inside** the log lock before appending each line, so timestamps are non-decreasing across threads (equal timestamps allowed), and the clock's start never changes. Each line carries the raw monotonic reading taken in the lock, as the time elapsed since the clock's start in the clock's own sub-millisecond unit (at least 1 µs precision); `RunContext` knows nothing of `speed` and converts nothing (D9): the test driver converts the times back to the bridge's time (TEST.md, section 3.4). The stop flag is set by `Bridge.stop()` and read by every thread (controllers and hardware) at least every `POLL`. | `QUEUE`, `POLL`, `now`, `log`, `stop`, `stopped`, bounded send/receive and stop-synchronisation helpers |
| `Messages` | Shared immutable vocabulary of section 3.1 messages and log entries; no behaviour, depends on nothing. | message types, log entry type |

Apart from the eight bounded queues (`QUEUE` >= 16: the six inboxes and the two reply queues) and `RunContext`, nothing is shared between threads (D1). The reply queues carry `Green`, `Red`, `Entered`, `Stopped` and `Passed` to the test driver, which plays the cars and boats; like every message between the environment and the hardware, they are not logged (section 3.1). When a reply queue is full, the road or river hardware waits at most `POLL` per try and rechecks the stop flag, retrying until the reply is sent or the run stops, as with the other queues (C2). It cannot deadlock because the test driver drains every reply before it sends and never blocks while a reply is unread (TEST.md, section 3.1). Every message, internal timer events included, is logged before it is sent and after it is received (D8), and controller times are passed when `Bridge` starts (D9).

### 3.5 Summary of design decisions

#### Summary of design decisions and their rationale

| # | Decision | Rationale | Source |
|---|---|---|---|
| D1 | The controller is three active objects (road controller, river controller, span controller), each with its own thread and one bounded, blocking inbox that receives the messages of all its senders; they share no memory and only exchange messages. | no data races; each component can be understood and reviewed alone | the brief's reference architecture; the airlock's D1 |
| D2 | The span controller drives the span: it alone commands the span motor and reads the span's position sensors. The road controller has the road light, the barriers and the sensor that tells whether the span is clear; the river controller has the approach sensor, the boat signal and the channel sensor. | the brief gives the river controller only the boat signals, and the span to one component; "the span moves only while the road is closed and the span is clear" stays in one state machine | [ADR-0001](docs/adr/0001-span-controller-drives-the-span.md) |
| D3 | The road is the holder of the span at rest. When a boat waits, the river controller sends `Request`; the span controller sends `Revoke` to the road, which answers `Release` once it is closed and the span is clear; the span rises and `Granted` goes to the river. After the boat, the river sends `Release` once the channel is clear and `SignalRed` has arrived, just after a `Request` if another boat waits; the span lowers and `Granted` goes back to the road, just after a `Revoke` if a `Request` was kept (D18, D20). | a real bridge keeps its road open at rest; one lock vocabulary (`Request`, `Granted`, `Release`, plus `Revoke`) for both sides, so one protocol to specify and review | [ADR-0002](docs/adr/0002-road-holds-the-span-by-default.md) |
| D4 | The hardware is part of the system, faked by threads; the cars and boats talk only to it. | real devices replace the fake with no other change; the environment never decides for the controller | the airlock's D3 |
| D5 | Each component decides in a function with no I/O, threads or clock; its thread does what was decided. | each decision function can be reviewed against its state machine line by line | the airlock's D4 |
| D6 | A component whose commanded movement is not confirmed in time enters a fault: it latches it, raises the alarm, keeps the span, sends nothing more, and keeps its thread draining, logging and ignoring everything until restart. | safety before service: keeping the span freezes the other side with no broadcast message, and draining avoids blocking senders on a full inbox; every bounded response holds "unless a fault occurs first" | [ADR-0003](docs/adr/0003-faults-latch-and-keep-the-span.md) |
| D7 | Boats come from one direction only, and the controller aims for one boat per opening (D12). | a small, explicitly simplified model with thorough tests: no second approach and signal, no ordering between sides | [ADR-0004](docs/adr/0004-boats-from-one-direction.md) |
| D8 | Every message is logged with its time, internal ones included, in the exact text this document fixes. | the tests check the whole system, the protocol between components included; every implementation shares the same expected logs | the airlock's D8; grilling record, Q10 |
| D9 | The components' times are parameters, given when the system starts; the controller uses only the real clock. | the tests run faster by giving shorter times; the times can be calibrated without changing the code | the airlock's D9 |
| D10 | Every actual log is checked whole against the safety properties by one shared Python checker next to tracecheck; no implementation has a check of its own. | a gap (`...`) in an expected log can hide a violation; the expected logs, reviewed by another member, are the independent oracle, and a second check in each language would add little | [ADR-0005](docs/adr/0005-shared-safety-checker.md), [ADR-0008](docs/adr/0008-one-python-step-checks-every-implementation.md) |
| D11 | The road controller gives the span back (`Release`) only once the barriers are confirmed down and the span is clear. It keeps whether the span is clear from its sensor's last event, in every state but `Fault` (D6). | P1 is decided in one place, the road controller, which has the barriers and the car sensor; the span controller trusts a `Release` and needs no road sensor | issue #6 |
| D12 | The boat signal turns red as soon as `ChannelOccupied` reaches the river controller; the river controller gives the span back once the channel is clear and `SignalRed` has arrived (P13). | the controller aims for one boat per opening (D7) by turning the signal red on `ChannelOccupied`; if a second boat enters while the river hardware still shows green, the hardware's channel count keeps the channel occupied until every boat has left (`ChannelClear` back to 0), and P13 holds `Release` until `SignalRed`; P2 is decided in one place, the river controller, which has the channel sensor | issue #6; grilling record, Q13, Q21; [ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md) |
| D13 | The road reopens in two steps: the barrier rises, and the road light turns green only once it is confirmed up (P14). | a car never drives at a barrier that is still moving; "road open" (glossary) holds as soon as the light is green | issue #6; [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md) |
| D14 | Messages with no transition in the current state are ignored, and still logged. | a message a state does not expect changes nothing, and can still be found in the logs (a `Request` that reaches a span controller in `Fault`) | the airlock's D6 |
| D15 | A controller that waits for a time keeps one timer, a deadline that its own thread checks; starting a timer replaces the running one, and a stopped timer never fires. The timer is a self-message: `StartTimer` and `StopTimer` are logged when sent, and `Timeout` when received. | no timer thread, and no late timeout from an old timer; the timers' times are checked from the log | the airlock's D5 |
| D16 | When no boat enters the channel within the give-up time, the boat signal turns red, and the river gives the span back once the river hardware confirms `SignalRed` (T20), or once a boat seen before `SignalRed` has left and `SignalRed` has arrived (T19, then T12 or T35 + T20). A boat still waiting at the approach gets the next opening (D18). | the road is not closed for ever for a boat that never comes; waiting for `SignalRed` over the river hardware's FIFO queue (AS11) ensures any boat that passed the signal before the red took effect reports `ChannelOccupied` before `SignalRed` | grilling record, Q13, Q26; boat give-up, Q5, Q8; [ADR-0011](docs/adr/0011-channel-starts-at-boat-signal.md) |
| D17 | The approach sensor reports occupancy, as the span's car sensor does: `ApproachOccupied` when the first boat arrives at the approach, `ApproachClear` when the last one leaves it, by passing the boat signal or by turning back. The approach ends at the boat signal, so a boat passing it leaves the approach before it enters the channel. | an arrival-only sensor forgets a boat still waiting after an opening, and a latched arrival cannot learn that a boat turned back; occupancy lets the river know whether a boat waits when an opening ends (issue #9) | [ADR-0006](docs/adr/0006-approach-sensor-reports-occupancy.md); boat give-up, Q4, Q10, Q11 |
| D18 | The river asks again at once when a boat waits; the road keeps its minimum open time. The river controller keeps whether a boat waits at the approach (`waiting`, from `ApproachOccupied` and `ApproachClear`, in every state); when it gives the span back it sends `Request` just before `Release` if a boat waits, and only `Release` otherwise. The span controller keeps a `Request` that comes while the river holds the span or the span lowers (`requested`), and once the span is down sends `Revoke` just before `Granted` to the road. The road controller starts `ROAD_MIN_OPEN` when it turns the road light green, keeps a `Revoke` that comes in `Closed`, `Reopening` or `MinOpen` (`revoked`), and closes when that time ends if it kept one. | the controller aims for one boat per opening, and cars get the road between openings (P9); a boat that arrived during an opening or stayed after a give-up is served (P8); P9 is about the road light, so it is decided by the road controller, which has it, as P1 is by the road (D11) and P2 by the river (D12); no component waits a worst case it cannot see, so a boat waits for the next opening only as long as the real movements and the minimum open time | grilling record, Q21; boat give-up, Q5, Q6, Q11; issue #9; span controller's wait, Q1, Q2, Q7, Q20; [ADR-0010](docs/adr/0010-road-keeps-its-minimum-open-time.md) |
| D19 | The movements' timeouts are the times of AS5: the road controller times each movement of the barriers with `BARRIER_TIME`, and the span controller each movement of the span with `SPAN_TIME`, from its command to its confirmation, each with its one timer (D15). A movement not confirmed by then is a fault (D6). | working devices never raise a false alarm (AS5); a slower movement is a fault, and the faulted controller keeps the span (D6). The airlock keeps a timeout (`MOVE_TIMEOUT`) above its typical travel time (`TRAVEL`); here AS5's times are already the worst case of a working device, above the fake hardware's travel times (TEST.md, `BARRIER_TRAVEL`, `SPAN_TRAVEL`) | issue #10; [ADR-0003](docs/adr/0003-faults-latch-and-keep-the-span.md); grilling record, Q8 (the movement timeouts were left to name); the airlock's P3 |
| D20 | When a transition sends two messages to one component, the one that component acts on comes last: the river sends `Request`, then `Release` (T24); the span controller sends `Revoke`, then `Granted` to the road (T34). The receiver keeps the first (T30, T31) and acts on the second. | every line of the log follows its cause, so the sender and the receiver never answer the pair at the same moment, and no expected log needs alternatives for the order of their lines (TEST.md, section 3.1) | span controller's wait, Q20; [ADR-0010](docs/adr/0010-road-keeps-its-minimum-open-time.md) |
| D21 | Cars come from one direction only: one entry with the road light, the one barrier, and the start of the span sensor's zone on one line; the far end is the exit only, with no light, no barrier, and no second sensor (C4, C8). | mirrors boats' single-direction model (C7, D7); a single `Light` command cannot govern a far entry, and a car already on the span drives off the far end while the barrier is down without breaking through (A1, S5, S16, X7) | [ADR-0013](docs/adr/0013-cars-from-one-direction.md); single-entry car geometry, Q1–Q2 |
| D22 | The three state machines and their single-thread hardware model are formally verified in TLA+ ([`model/LiftBridge.tla`](model/LiftBridge.tla)), Figures 4–6 match the model transition by transition, and `safetycheck/` checks only whole-log safety invariants while `tracecheck` checks bounded responses and P11. | stops protocol and concurrency flaws before spec freeze without duplicating an "unless" excuse engine in Python or keeping a third transition table | [ADR-0012](docs/adr/0012-tla-model-and-safety-only-checker.md); spec hardening, Q1–Q17 |
