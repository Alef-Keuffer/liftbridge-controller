# Lift bridge controller: specification

This document specifies the context, requirements and design of a lift bridge controller, independently of the programming language. A test plan is provided in [TEST.md](TEST.md). Three implementations share them, in Rust, Java and Ada/SPARK ([ADR-0007](docs/adr/0007-three-implementations-one-owner-each.md)). The vocabulary is in [GLOSSARY.md](GLOSSARY.md), and the history of the decisions in [docs/adr/](docs/adr/) and [docs/grilling/](docs/grilling/); this document always shows the current state. To facilitate cross reference and traceability (including from code), every item has an id: J journeys, A and E flows, P properties, C constraints, AS assumptions, X exclusions, T transitions, D decisions; TEST.md adds S scenarios.


## 1. Context

A lift bridge carries a road over a canal. Its span is shared: cars need it down, and boats need it raised. The controller lets cars cross while the span is down and the road is open, and gives the span to the river when a boat waits: it closes the road, raises the span, lets one boat pass, lowers the span and reopens the road. At rest the span is down, the road is open and the boat signal is red.

The controller is made of three components (D2, D3):

- the **road controller**, in charge of the road side;
- the **river controller**, in charge of the river side;
- the **span controller**, which owns the span: it alone moves it, and it decides whether the road or the river is the holder.

Their sensors and actuators:

| Component | Sensors | Actuators |
|---|---|---|
| Road controller | the barriers' confirmation (up, down); the sensor that tells whether the span is clear of cars | the road light (green or red); the barriers (up or down); the alarm |
| River controller | the approach sensor, which tells whether the approach is clear of boats; the sensor that tells whether the channel is clear of boats | the boat signal (green or red) |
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
| A2 | A boat arrives at the approach during an opening, or after one has ended but before the road has been open `ROAD_MIN_OPEN` again (J2). | One boat passes per opening (D7, D12), so the boat waits. The river notes that a boat waits (`waiting`), and sends `Request` for the next opening as soon as it gives the span back, or at once if it has already given it back. The span controller keeps a `Request` that comes while the river holds the span or it lowers, and the road keeps the `Revoke` that follows until it has been open `ROAD_MIN_OPEN`; then the road closes for the next opening (P8, P9, D18). If the boat has left the approach before the river gives the span back, the river asks for nothing. |
| A3 | A car passes the road light just before it turns red (J2). | The road light stands at the span's edge, so the car is on the span at once, and seen there. The barriers go down at once after the red. The road hardware is one thread with one queue to the road controller, so the car's `SpanOccupied` reaches the road before the `BarriersDown` that follows the red, and the road gives the span back only once the car has left (A1, D11; [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). |
| E1 | No boat enters the channel within the give-up time, `BOAT_GIVE_UP`, after the boat signal turns green (J2): the boat is slow, or has turned back (`ApproachClear`, which cancels no `Request`: section 3.3). | The river controller turns the boat signal red, then waits the channel clearance time, `CHANNEL_CLEARANCE`, in case a boat was passing the signal as it turned red (AS6). If no boat enters the channel in that time, the river gives the span back at the end of the wait (P7); the span lowers and the road reopens, and the opening ends with no boat passing (P6). If a boat enters it in that time, it passes as in J2: the river gives the span back once the channel is clear (P2), and the road reopens as after any opening (P5). Either way, a boat still waiting at the approach when the opening ends gets the next one (A2, P8). |
| E2 | The barriers do not confirm that they are down within `BARRIER_TIME` of the road controller's `Barriers(Down)`, or up within `BARRIER_TIME` of its `Barriers(Up)` (J2): they are broken or blocked. | The road controller enters a fault: it raises the alarm, keeps the span, and ignores every message until restart (P11, P12, D6, X9). If the barriers were going down, the road never gives the span back: the span does not rise, and the boat waits at the approach. If they were going up, the road light stays red, and cars wait at it; the span controller's next `Revoke` goes unanswered, so a boat waiting for the next opening waits too. |
| E3 | The span does not confirm that it is raised within `SPAN_TIME` of the span controller's `Motor(Raise)`, or down within `SPAN_TIME` of its `Motor(Lower)` (J2): it is broken or blocked. | The span controller enters a fault: it raises the alarm, keeps the span, and ignores every message until restart (P11, P12, D6, X9). Neither side is granted the span, so the road stays closed and the boat signal red. If the span was rising, the boat waits at the approach; if it was lowering, cars wait at the road light, and the river's `Request` for the next opening goes unanswered, so a boat waiting for the next opening waits too. |

### 2.2 Non-functional requirements: temporal properties

The temporal properties (P1, P2, …), each one sentence that can be checked on a log, with the hazard it guards against and its times as named values. The log lines they name are those of section 3.1. P1 and P3 read the span's position from the log: down at rest, then set by each of the four span messages, whatever the position before it: rising after `Out(Span, Motor(Raise))`, raised after `In(Span, Raised)`, lowering after `Out(Span, Motor(Lower))` and down after `In(Span, Down)`. No other message, `Out(Span, Alarm)` included, changes it.

#### Temporal properties

| # | Kind | Property | Hazard if violated |
|---|---|---|---|
| P1 | safety | The span moves, or stays raised, only while the road is closed and the span is clear: whenever the span's position is not down (from each span message other than `In(Span, Down)` to the next `In(Span, Down)`), the last road light command is `Out(Road, Light(Red))`, the barriers have been confirmed down (`In(Road, BarriersDown)`) with no `Out(Road, Barriers(Up))` since, and every `In(Road, SpanOccupied)` has been followed by an `In(Road, SpanClear)`. | a car is on a moving span, or drives onto a raised one (severe) |
| P2 | safety | The span never lowers while a boat is in the channel: no `Out(Span, Motor(Lower))` comes after an `In(River, ChannelOccupied)` that has no `In(River, ChannelClear)` after it. | the span comes down on a boat (severe) |
| P3 | safety | The boat signal is green only while the span is raised: whenever the boat signal is green (from each `Out(River, Signal(Green))` to the next `Out(River, Signal(Red))`), the span's position is raised. | a boat sails into a span that is down or moving (severe) |
| P4 | bounded response | A boat seen at the approach (`In(River, ApproachOccupied)`) while the road is open and has been for at least `ROAD_MIN_OPEN` (at the start, AS3, or `ROAD_MIN_OPEN` after the last `Out(Road, Light(Green))` with no `Out(Road, Light(Red))` since), gets the boat signal green (`Out(River, Signal(Green))`) within `BOAT_WAIT_LIMIT` = 30 s, even if it has turned back since (the river has already sent `Request`, which nothing cancels), unless a car stays on the span longer than `CROSSING_TIME` (AS4, A1) or a fault occurs first: an `Out(Road, Alarm)` or `Out(Span, Alarm)` comes before the green, because the barriers did not go down or the span did not rise in this opening, or the span did not lower or the barriers did not go up in an earlier one, and the faulted controller keeps the span (E2, E3, D6). The worst case: a car passed the road light just as it turned red, so it is on the span (A3) and leaves it within `CROSSING_TIME`; the barriers go down (`BARRIER_TIME`); the road gives the span back at the later of the two; then the span rises (`SPAN_TIME`). | a boat waits for ever at the approach (medium) |
| P5 | bounded response | Once the boat has left the channel (`In(River, ChannelClear)`), the road is open again (`Out(Road, Light(Green))`) within `ROAD_REOPEN_LIMIT` = 25 s, unless the span does not lower or the barriers do not go up in time: an `Out(Span, Alarm)` or `Out(Road, Alarm)` comes first (E2, E3, D6). The span lowers (`SPAN_TIME`), then the barriers rise (`BARRIER_TIME`). | cars wait for ever at a closed road (medium) |
| P6 | bounded response | The boat signal stays green at most `BOAT_GIVE_UP` = 20 s: every `Out(River, Signal(Green))` is followed by an `Out(River, Signal(Red))` within `BOAT_GIVE_UP`. If no boat has entered the channel by then (E1), the road is open again (`Out(Road, Light(Green))`) within `GIVE_UP_REOPEN_LIMIT` = 30 s of that `Out(River, Signal(Red))`, unless a boat enters the channel during the channel clearance time (then P5 applies once it has left) or the span does not lower or the barriers do not go up in time (an `Out(Span, Alarm)` or `Out(Road, Alarm)` comes first; E2, E3, D6). The channel clearance time passes (`CHANNEL_CLEARANCE`), the span lowers (`SPAN_TIME`), then the barriers rise (`BARRIER_TIME`). | the road stays closed for ever for a boat that never enters the channel (medium) |
| P7 | safety | After a give-up, the river gives the span back no sooner than the channel clearance time: when the boat signal turns red on the give-up timer (`In(River, Timeout)` then `Out(River, Signal(Red))`, E1), the next `Out(River, Release)` comes at least `CHANNEL_CLEARANCE` = 5 s after that `Out(River, Signal(Red))`, unless an `In(River, ChannelOccupied)` comes between them: the channel sensor has then seen the boat, and P2 keeps the span up until it has left. | the span comes down on a boat that passed the boat signal as it turned red, before the channel sensor saw it (severe) |
| P8 | bounded response | A boat still waiting when an opening ends gets the next one: if the approach is occupied (its last `In(River, ApproachOccupied)` or `In(River, ApproachClear)` was `ApproachOccupied`) at an `Out(River, Release)`, or becomes occupied (`In(River, ApproachOccupied)`) before the road has been open `ROAD_MIN_OPEN` after that `Out(River, Release)` (before `ROAD_MIN_OPEN` after the first `Out(Road, Light(Green))` that follows it), the boat signal turns green (`Out(River, Signal(Green))`) within `NEXT_BOAT_LIMIT` = 85 s of that `Out(River, Release)`, unless a car stays on the span longer than `CROSSING_TIME` (AS4, A1) or a fault occurs first: an `Out(Span, Alarm)` or `Out(Road, Alarm)` comes before the green, because the span did not lower or the barriers did not go up after that `Out(River, Release)`, or the barriers did not go down or the span did not rise in the next opening (E2, E3, D6). The span lowers and the road reopens (`ROAD_REOPEN_LIMIT`), the road keeps its minimum open time (`ROAD_MIN_OPEN`, P9, D18), then the next opening takes at most `BOAT_WAIT_LIMIT`, as in P4. | a boat that arrived during an opening, or stayed after a give-up, waits for ever at the approach (medium) |
| P9 | safety | The road stays open at least the minimum open time between two openings: no `Out(Road, Light(Red))` comes within `ROAD_MIN_OPEN` = 30 s of the `Out(Road, Light(Green))` before it. The road keeps its minimum open time itself (T8, T32, D18). | cars wait for ever at a closed road while boats keep coming (medium) |
| P10 | — | Withdrawn ([ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). | — |
| P11 | robustness | A movement not confirmed in time raises the alarm at that moment, and only then: an `Out(Road, Alarm)` comes `BARRIER_TIME` = 5 s after an `Out(Road, Barriers(Down))` or `Out(Road, Barriers(Up))` with no `In(Road, BarriersDown)` or `In(Road, BarriersUp)` within `BARRIER_TIME` of it, and an `Out(Span, Alarm)` comes `SPAN_TIME` = 20 s after an `Out(Span, Motor(Raise))` or `Out(Span, Motor(Lower))` with no `In(Span, Raised)` or `In(Span, Down)` within `SPAN_TIME` of it; no alarm comes otherwise, and a confirmation that comes later is logged and ignored (D14). Working barriers and a working span confirm within those times (AS5), so they never raise it (E2, E3, D19). | stuck barriers or a stuck span block the bridge with no warning, or a false alarm stops it for nothing (medium) |
| P12 | safety | A fault latches and keeps the span: after an `Out(Road, Alarm)` the road controller sends nothing more (no `Out(Road, …)`), and after an `Out(Span, Alarm)` the span controller sends nothing more (no `Out(Span, …)`), until restart (D6, X9). | a controller whose barriers or span are stuck goes on as if they had moved: the road gives the span back with the barriers not down, or turns the road light green with them not up; the span controller grants the span while it is neither down nor raised (severe) |

The required times of P4 to P9 and P11, and the times they are built from, which are assumptions on the environment (AS4 to AS6):

| Name | Value | Meaning |
|---|---|---|
| `BARRIER_TIME` | 5 s | the most a working barrier pair takes to go down or up (AS5); also the road controller's timeout for that movement: barriers not confirmed by then are a fault (P11, D19) |
| `SPAN_TIME` | 20 s | the most a working span takes to rise or lower (AS5); also the span controller's timeout for that movement: a span not confirmed by then is a fault (P11, D19) |
| `CROSSING_TIME` | 10 s | the most a car takes to cross the span once on it (AS4) |
| `BOAT_WAIT_LIMIT` | 30 s | `max(BARRIER_TIME, CROSSING_TIME) + SPAN_TIME` (P4) |
| `ROAD_REOPEN_LIMIT` | 25 s | `SPAN_TIME + BARRIER_TIME` (P5) |
| `BOAT_GIVE_UP` | 20 s | the give-up time: the most the boat signal stays green with no boat entering the channel (E1, P6) |
| `CHANNEL_CLEARANCE` | 5 s | the channel clearance time: the most a boat that was passing the boat signal as it turned red takes to reach the channel sensor (AS6, P7) |
| `GIVE_UP_REOPEN_LIMIT` | 30 s | `CHANNEL_CLEARANCE + SPAN_TIME + BARRIER_TIME` (P6) |
| `ROAD_MIN_OPEN` | 30 s | the minimum open time: the least the road stays open between two openings; also the road controller's timer in `MinOpen` (P9, D18) |
| `NEXT_BOAT_LIMIT` | 85 s | `ROAD_REOPEN_LIMIT + ROAD_MIN_OPEN + BOAT_WAIT_LIMIT` (P8) |

All are temporal properties: statements about the valid traces of events over time, checkable on the event logs. P1 to P3, P7, P9 and P12 are safety properties (nothing bad ever happens), checked over each whole log (D10); P4 to P6 and P8 are bounded responses (something good happens within a time limit), each of which a fault may stop (E2, E3); P11 is a robustness property, the controller's response to a device that breaks. The time a message takes between threads is left out of the bounds: the tests allow for it (TEST.md, `SLACK`). P1 is stronger than the brief's "the span never moves while a barrier is open or a car is on it": it also forbids reopening the road while the span is raised. The protocol by which the span is shared, which makes P1 to P3 hold, is part of the design (section 3.1).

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
| C1 | Each component (road controller, river controller, span controller) runs on its own thread, with one bounded, blocking inbox; they share nothing but the queues and the run context: the event log, the clock and the stop flag (D1). |
| C2 | The hardware is faked by threads, behind the same queues that the software of real devices would use (D4). |
| C3 | The code uses only the standard library of its language, and a test framework. |
| C4 | The barriers are one logical pair, at both ends of the span: one command moves them, and one confirmation says they have arrived. |
| C5 | The road light is green or red only: there is no amber. |
| C6 | One sensor says whether the span is clear of cars. |
| C7 | Boats come from one side only: one approach, one boat signal and one channel sensor (D7). |

Assumptions, on the environment:

| # | Assumption |
|---|---|
| AS1 | Cars obey the road light: no car passes it while it is red. |
| AS2 | Boats obey the boat signal: no boat enters the channel while the signal is red, except one that was passing the signal as it turned red (AS6). |
| AS3 | The system starts at rest: the span is down, the road is open, the boat signal is red, and no car or boat is on the span or in the channel. |
| AS4 | A car on the span leaves it within `CROSSING_TIME` = 10 s. A car that stays longer (broken down, stopped) is allowed, but then no bound on a boat's wait holds (grilling record, Q14). |
| AS5 | Working barriers go down or up in less than `BARRIER_TIME` = 5 s, and a working span rises or lowers in less than `SPAN_TIME` = 20 s. A movement not confirmed in that time is a fault (E2, E3, D19). |
| AS6 | A boat that is passing the boat signal as it turns red cannot stop: it reaches the channel sensor within `CHANNEL_CLEARANCE` = 5 s. A boat that sees the signal turn red before it reaches it stays at the approach, out of the channel (AS2). |
| AS7 | Withdrawn ([ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). |

Exclusions, left out of this model:

| # | Exclusion |
|---|---|
| X1 | An operator, or a manual mode. |
| X2 | Priority for emergency cars (ambulances, fire engines). |
| X3 | Pedestrians and cyclists. |
| X4 | Detecting a boat's height: every boat needs the span raised. |
| X5 | Weather. |
| X6 | Partial raises: the span is either down or raised once it stops. |
| X7 | Cars breaking through the barriers. |
| X8 | Boats from the other side of the bridge (C7). |
| X9 | Resetting a fault: it lasts until restart (D6). |
| X10 | The barriers striking a car: a car that passed the road light just before it turned red may be under the barriers as they start down, and real barriers stop on an obstruction (A3, [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). |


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
    hwRiver ---|"ApproachOccupied, ApproachClear, ChannelOccupied, ChannelClear ↓\n↑ Signal"| river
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
| `Enter`, `Leave` | car → road hardware | a car tries to drive onto the span (accepted only while the road light is green, AS1); it drives off the span | not logged |
| `Green`, `Red` | road hardware → car | the road light turns green or red | not logged |
| `Entered`, `Stopped` | road hardware → car | outcome of an `Enter`: the car entered the span (road light was green), or stopped at a red road light | not logged |
| `Arrive`, `TurnBack` | boat → river hardware | a boat reaches the approach; a boat at the approach turns back (valid regardless of the boat signal) | not logged |
| `Pass`, `Leave` | boat → river hardware | a boat at the approach tries to pass the boat signal (accepted only while the signal is green, AS2, leaving the approach and entering the channel in one step); it leaves the channel | not logged |
| `Green`, `Red` | river hardware → boat | the boat signal turns green or red | not logged |
| `Passed`, `Stopped` | river hardware → boat | outcome of a `Pass`: the boat passed the boat signal (signal was green), or stopped at a red boat signal | not logged |
| `SpanOccupied`, `SpanClear` | road hardware → road controller | the span's car sensor: the first car has driven onto the span; the last car has driven off it | `In(Road, SpanOccupied)`, `In(Road, SpanClear)` |
| `BarriersDown`, `BarriersUp` | road hardware → road controller | the barriers' confirmation: down; up | `In(Road, BarriersDown)`, `In(Road, BarriersUp)` |
| `Light(Red)`, `Light(Green)` | road controller → road hardware | set the road light | `Out(Road, Light(Red))`, `Out(Road, Light(Green))` |
| `Barriers(Down)`, `Barriers(Up)` | road controller → road hardware | start moving the barriers | `Out(Road, Barriers(Down))`, `Out(Road, Barriers(Up))` |
| `Alarm` | road controller → road hardware | sound the alarm: the barriers did not confirm in time (E2) | `Out(Road, Alarm)` |
| `ApproachOccupied`, `ApproachClear` | river hardware → river controller | the approach sensor: the first boat has arrived at the approach; the last boat has left it, by passing the boat signal or by turning back | `In(River, ApproachOccupied)`, `In(River, ApproachClear)` |
| `ChannelOccupied`, `ChannelClear` | river hardware → river controller | the channel sensor: a boat has entered the channel; the last boat has left it | `In(River, ChannelOccupied)`, `In(River, ChannelClear)` |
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
- **Granted to the river.** Once the span is confirmed raised, the span controller sends `Granted` to the river controller, which turns the boat signal green. The signal turns red as soon as the boat enters the channel (D12).
- **Release by the river.** The river controller sends `Release` once the channel is clear. Only then does the span controller lower the span. If a boat waits, the river asks again at once: it sends `Request` just before that `Release`, and the span controller keeps it (D18, D20).
- **Granted to the road.** Once the span is confirmed down, the span controller sends `Granted` to the road controller, which raises the barriers and, once they are confirmed up, turns the road light green (D13). If the span controller kept a `Request`, it sends `Revoke` just before that `Granted` (D20). The road then stays open at least `ROAD_MIN_OPEN`, and keeps a `Revoke` that comes before that time ends (P9, D18).
- **Fault.** The road controller times each movement of the barriers with `BARRIER_TIME`, and the span controller each movement of the span with `SPAN_TIME` (D19). A movement not confirmed by then is a fault: the controller raises the alarm, keeps the span, sends nothing more and ignores every message until restart (E2, E3, D6). No message tells the other components: they wait for a `Release`, a `Granted` or an answer to their `Request` that never comes.

Each side uses the span only while it holds it, and gives it back only once its own side is safe: the road closed and the span clear, or the channel clear. The span moves only between a `Release` and the next `Granted`, so P1 to P3 hold as long as every component follows the protocol; the state machines (section 3.3) specify it in full, and the tests check it (TEST.md, criterion 4).

Each side's hardware is part of the system (D4). Here it is a fake: one thread for each of the road, the river and the span, standing for both the device's software and the device itself. The software of real devices would replace it behind the same queues, and nothing else would change. The road hardware counts the cars on the span, so that its sensor says `SpanOccupied` when the first one enters and `SpanClear` when the last one leaves. It is one thread with one inbox and one queue to the road controller, so its messages reach the road in the order it sends them: a car seen on the span before the barriers are down is reported (`SpanOccupied`) before `BarriersDown` (A3, [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). On `Enter`, it checks its own road light state (AS1): if the road light is green, it increments the span car count (sending `SpanOccupied` if it was 0) and replies `Entered`; if the road light is red, it leaves the count unchanged, sends nothing to the road controller, and replies `Stopped`. The river hardware counts the boats at the approach and in the channel in the same way. The approach ends at the boat signal, so on `Pass` it checks its own boat signal state (AS2): if the boat signal is green, it decrements the approach count (sending `ApproachClear` if it reaches 0), increments the channel count (sending `ChannelOccupied` if it was 0), and replies `Passed` in one step — so `ApproachClear`, if no other boat waits, is always sent before `ChannelOccupied` (D17); if the boat signal is red, it leaves both counts unchanged, sends nothing to the river controller, and replies `Stopped`. On `TurnBack`, it decrements the approach count (sending `ApproachClear` if it reaches 0) regardless of the boat signal. Because each hardware object is one thread with one FIFO inbox, `Enter` and `Pass` are ordered atomically against `Light(Red)` and `Signal(Red)`, and their replies (`Entered`/`Stopped`, `Passed`/`Stopped`, in FIFO order) keep the environment in sync with the hardware whenever an attempt races with `Red` (TEST.md, section 3.1). The alarm sounds at the bridge; the cars and boats do not react to it, since they obey only the road light and the boat signal (AS1, AS2).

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

Every arrow answers one received before it: the span rises because the road released it, and the boat signal turns red because the boat entered the channel. The river only notes `ApproachClear` (T23), so no arrow answers it. A note `t = …` beside the environment gives the time of its first action. Timers are self-messages, since each controller keeps its own (D15); the road and the span controller time each movement they command, and stop the timer when it is confirmed (D19). The barriers go down at once after the road light turns red (T3, A3). No boat waits when the river gives the span back, so the river sends only `Release` and is idle again at once (T25); had one waited, the river would have sent `Request` just before `Release`, and the span controller `Revoke` just before `Granted` (T24, T34, D20). The road starts its minimum open time when it turns the road light green; no `Revoke` comes before it ends, so the road stays open (T33, D18).

### 3.3 State machines

Each controller decides with a state machine. In the code, each is a decision function: given the state and a message, it returns the next state and what to do, with no I/O, threads or clock; the controller's thread does what was decided (D5). The code can then be reviewed against the diagram, transition by transition. Each transition is labelled with its id, then `event [guard] / actions`; the actions are sent in the order listed. An arrow into a choice carries the event and the actions done whatever the guard, if any; the transitions out of it carry the ids, the guards and their own actions. In M2, T12 and T20 keep their ids on the arrows into the choice, which both lead to. A message with no transition in the current state is ignored (D14).

**M1: Road controller**

```mermaid
stateDiagram-v2
    direction LR
    state RoadController {
        state released <<choice>>
        state minOpenEnds <<choice>>
        [*] --> Open
        Open --> Closing: T3 Revoke / Light(Red), Barriers(Down), StartTimer(BARRIER_TIME)
        Closing --> released: BarriersDown
        released --> Closed: T4 [clear] / StopTimer, Release
        released --> WaitingClear: T5 [not clear] / StopTimer
        WaitingClear --> Closed: T6 SpanClear / clear = true, Release
        Closed --> Reopening: T7 Granted / Barriers(Up), StartTimer(BARRIER_TIME)
        Reopening --> MinOpen: T8 BarriersUp / StopTimer, Light(Green), StartTimer(ROAD_MIN_OPEN)
        MinOpen --> minOpenEnds: Timeout
        minOpenEnds --> Closing: T32 [revoked] / revoked = false, Light(Red), Barriers(Down), StartTimer(BARRIER_TIME)
        minOpenEnds --> Open: T33 [not revoked]
        Closing --> Fault: T26 Timeout / Alarm
        Reopening --> Fault: T27 Timeout / Alarm
    }
```
**Figure 4.** *UML state machine diagram M1, of the road controller: its transitions T1 to T8, T26, T27 and T31 to T33 (T21 is withdrawn: [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). `MinOpen` is the road open for less than its minimum open time since it reopened; `Open` is the road open for longer, or since the start; `Closed` is the road closed with the span given back; `Fault` is latched until restart (D6). T1, T2 and T31 are internal transitions, not drawn.*

Variables: `clear`, whether the span is clear of cars, true at the start (AS3); `revoked`, whether a `Revoke` came before the road had been open its minimum time, false at the start. Three internal transitions keep them, with no output and no change of state:

- T1: `SpanOccupied / clear = false`, in every state but `WaitingClear` and `Fault`;
- T2: `SpanClear / clear = true`, in every state but `WaitingClear` and `Fault`;
- T31: `Revoke / revoked = true`, in `Closed`, `Reopening` and `MinOpen`.

In `WaitingClear`, `SpanClear` takes T6 instead, and `SpanOccupied` is ignored. In `Fault`, every message is ignored (D6). A car crossing at rest (J1) takes T1 then T2. The road gives the span back only once the barriers are down and the span is clear (T4 or T6, D11); a car that stays on the span keeps it in `WaitingClear` (A1).

The road light turns red and the barriers start down in one transition, T3 ([ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). A car that passed the light just before it turned red is already on the span, since the light stands at the span's edge, and the road hardware reports its `SpanOccupied` before the `BarriersDown` that follows, so T1 has noted it before T4 or T5 decides (A3). The road's one timer runs the barriers' movement in `Closing` and `Reopening`, and the minimum open time in `MinOpen` (D15, D18, D19). The barriers' confirmation stops it (T4, T5), or replaces it with the minimum open time (T8); a `Timeout` in `Closing` or `Reopening` means that the barriers did not confirm in time, and the road enters `Fault` and raises the alarm (T26, T27, E2). A `Timeout` in `MinOpen` ends the minimum open time: if a `Revoke` came in `Closed`, `Reopening` or `MinOpen`, the road closes at once, with T3's actions (T32); otherwise it is open, and a later `Revoke` takes T3 (T33, P9). A `Timeout` in `Open`, `WaitingClear` or `Closed` comes from no running timer and cannot happen (D15). In `Fault` a `Revoke` is ignored, so a road whose barriers stuck going up keeps the span (E2).

**M2: River controller**

```mermaid
stateDiagram-v2
    direction LR
    state RiverController {
        state boatWaits <<choice>>
        [*] --> Idle
        Idle --> Waiting: T9 ApproachOccupied / waiting = true, Request
        Waiting --> Entering: T10 Granted / Signal(Green), StartTimer(BOAT_GIVE_UP)
        Entering --> Passing: T11 ChannelOccupied / Signal(Red), StopTimer
        Passing --> boatWaits: T12 ChannelClear
        Entering --> GivenUp: T18 Timeout / Signal(Red), StartTimer(CHANNEL_CLEARANCE)
        GivenUp --> Passing: T19 ChannelOccupied / StopTimer
        GivenUp --> boatWaits: T20 Timeout
        boatWaits --> Waiting: T24 [waiting] / Request, Release
        boatWaits --> Idle: T25 [not waiting] / Release
    }
```
**Figure 5.** *UML state machine diagram M2, of the river controller: its transitions T9 to T12, T18 to T20, T24 and T25. In `Idle` the boat signal is red and the river has not asked for the span; in `Entering` the signal is green and the boat has yet to enter the channel; in `GivenUp` the signal is red after the give-up time, and the river waits the channel clearance time before trusting the channel clear. T22 and T23 are internal transitions, not drawn.*

Variable: `waiting`, whether a boat waits at the approach, false at the start (AS3). T9 sets it, and two internal transitions keep it, with no output and no change of state:

- T22: `ApproachOccupied / waiting = true`, in every state but `Idle`, where `ApproachOccupied` takes T9 instead;
- T23: `ApproachClear / waiting = false`, in every state.

The boat signal turns red as soon as a boat enters the channel (T11), so one boat passes per opening (D7, D12). A boat that arrives during an opening is noted by T22, and waits for the next one (A2).

When the river gives the span back (T12 or T20), it asks again at once if a boat waits, whether the boat arrived during the opening or stayed after a give-up (T24, P8, D18); otherwise it is idle again (T25). It sends `Request` before `Release`, the message the span controller acts on (D20). The span controller keeps the `Request` while the river still holds the span (T30), then lowers the span on the `Release`. The road keeps the `Revoke` that follows until it has been open its minimum time (T31, P9). A boat that has left the approach by then, by turning back, gets no opening (T23); one that turns back after T9 or T24 has sent `Request` still gets one, which ends at the give-up time (E1), since nothing cancels a `Request`.

If no boat enters the channel within `BOAT_GIVE_UP` of the signal turning green, the timer turns the signal red (T18, E1). A boat may have been passing the signal just then (AS6), and its `ChannelOccupied` may still be on its way, so the river does not trust the channel clear at once: it waits `CHANNEL_CLEARANCE` (D16). A boat seen in the channel in that time passes as in J2, and the river gives the span back once it has left (T19, then T12); otherwise the river gives the span back at the end of the wait (T20). The channel is clear in `Entering` and `GivenUp`, since no boat has entered it since the river last gave the span back, or since the start, so no variable is needed. A `Timeout` in `Idle`, `Waiting` or `Passing` comes from no running timer and cannot happen (D15).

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
        RiverHolds --> Lowering: T16 Release(River) / Motor(Lower), StartTimer(SPAN_TIME)
        Lowering --> lowered: Down / StopTimer
        lowered --> Revoking: T34 [requested] / Revoke, Granted(Road), requested = false
        lowered --> RoadHolds: T17 [not requested] / Granted(Road)
        Raising --> Fault: T28 Timeout / Alarm
        Lowering --> Fault: T29 Timeout / Alarm
    }
```
**Figure 6.** *UML state machine diagram M3, of the span controller: its transitions T13 to T17, T28 to T30 and T34. The span is down in `RoadHolds` and `Revoking`, and raised in `RiverHolds`; it moves only in `Raising` and `Lowering` (D3). In `Fault` it is wherever it stuck, and the span controller keeps it until restart (D6). T30 is an internal transition, not drawn.*

Variable: `requested`, whether a `Request` came while the river held the span or the span lowered, false at the start. One internal transition keeps it, with no output and no change of state:

- T30: `Request / requested = true`, in `RiverHolds` and `Lowering`.

Once the span is down, the span controller grants it back to the road (T17); if it kept a `Request`, it sends `Revoke` just before the `Granted` (T34, D20). The road keeps the `Revoke` (T31), reopens on the `Granted`, and closes once it has been open its minimum time (P9, D18). Otherwise the holder is part of the state. Any other `Request` when the road does not hold the span, and a `Release` from a side that does not hold it, are ignored (D14). Correct controllers never send them, but the span controller does not rely on it.

The span controller keeps one timer, for the span's movement (D15, D19). The span's confirmation stops it (T15, and `Down` before T34 or T17); a `Timeout` in `Raising` or `Lowering` means that the span did not confirm in time, and the span controller enters `Fault` and raises the alarm (T28, T29, E3). A `Timeout` in any other state comes from no running timer and cannot happen. In `Fault`, every message is ignored (D6): a `Request` kept in `RiverHolds` or `Lowering`, or one that comes after the fault, goes unanswered.

### 3.4 Implementation modules

### 3.5 Summary of design decisions

#### Summary of design decisions and their rationale

| # | Decision | Rationale | Source |
|---|---|---|---|
| D1 | The controller is three active objects (road controller, river controller, span controller), each with its own thread and one bounded, blocking inbox that receives the messages of all its senders; they share no memory and only exchange messages. | no data races; each component can be understood and reviewed alone | the brief's reference architecture; the airlock's D1 |
| D2 | The span controller drives the span: it alone commands the span motor and reads the span's position sensors. The road controller has the road light, the barriers and the sensor that tells whether the span is clear; the river controller has the approach sensor, the boat signal and the channel sensor. | the brief gives the river controller only the boat signals, and the span to one component; "the span moves only while the road is closed and the span is clear" stays in one state machine | [ADR-0001](docs/adr/0001-span-controller-drives-the-span.md) |
| D3 | The road is the holder of the span at rest. When a boat waits, the river controller sends `Request`; the span controller sends `Revoke` to the road, which answers `Release` once it is closed and the span is clear; the span rises and `Granted` goes to the river. After the boat, the river sends `Release` once the channel is clear, just after a `Request` if another boat waits; the span lowers and `Granted` goes back to the road, just after a `Revoke` if a `Request` was kept (D18, D20). | a real bridge keeps its road open at rest; one lock vocabulary (`Request`, `Granted`, `Release`, plus `Revoke`) for both sides, so one protocol to specify and review | [ADR-0002](docs/adr/0002-road-holds-the-span-by-default.md) |
| D4 | The hardware is part of the system, faked by threads; the cars and boats talk only to it. | real devices replace the fake with no other change; the environment never decides for the controller | the airlock's D3 |
| D5 | Each component decides in a function with no I/O, threads or clock; its thread does what was decided. | each decision function can be reviewed against its state machine line by line | the airlock's D4 |
| D6 | A component whose commanded movement is not confirmed in time enters a fault: it latches it, raises the alarm, keeps the span, and ignores everything until restart. | safety before service: keeping the span freezes the other side with no broadcast message; every bounded response holds "unless a fault occurs first" | [ADR-0003](docs/adr/0003-faults-latch-and-keep-the-span.md) |
| D7 | Boats come from one direction only, and one boat passes per opening. | a small, explicitly simplified model with thorough tests: no second approach and signal, no ordering between sides, no boat-vs-boat race | [ADR-0004](docs/adr/0004-boats-from-one-direction.md) |
| D8 | Every message is logged with its time, internal ones included, in the exact text this document fixes. | the tests check the whole system, the protocol between components included; every implementation shares the same expected logs | the airlock's D8; grilling record, Q10 |
| D9 | The components' times are parameters, given when the system starts; the controller uses only the real clock. | the tests run faster by giving shorter times; the times can be calibrated without changing the code | the airlock's D9 |
| D10 | Every actual log is checked whole against the safety properties by one shared Python checker next to tracecheck; no implementation has a check of its own. | a gap (`...`) in an expected log can hide a violation; the expected logs, reviewed by another member, are the independent oracle, and a second check in each language would add little | [ADR-0005](docs/adr/0005-shared-safety-checker.md), [ADR-0008](docs/adr/0008-one-python-step-checks-every-implementation.md) |
| D11 | The road controller gives the span back (`Release`) only once the barriers are confirmed down and the span is clear. It keeps whether the span is clear from its sensor's last event, in every state but `Fault` (D6). | P1 is decided in one place, the road controller, which has the barriers and the car sensor; the span controller trusts a `Release` and needs no road sensor | issue #6 |
| D12 | The boat signal turns red as soon as a boat enters the channel; the river controller gives the span back once the channel is clear. | one boat per opening (D7): a second boat never gets the green meant for the first; P2 is decided in one place, the river controller, which has the channel sensor | issue #6; grilling record, Q13, Q21 |
| D13 | The road reopens in two steps: the barriers rise, and the road light turns green only once they are confirmed up. | a car never drives at barriers that are still moving; "road open" (glossary) holds as soon as the light is green | issue #6; [ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md) |
| D14 | Messages with no transition in the current state are ignored, and still logged. | a message a state does not expect changes nothing, and can still be found in the logs (a `Request` that reaches a span controller in `Fault`) | the airlock's D6 |
| D15 | A controller that waits for a time keeps one timer, a deadline that its own thread checks; starting a timer replaces the running one, and a stopped timer never fires. The timer is a self-message: `StartTimer` and `StopTimer` are logged when sent, and `Timeout` when received. | no timer thread, and no late timeout from an old timer; the timers' times are checked from the log | the airlock's D5 |
| D16 | When no boat enters the channel within the give-up time, the boat signal turns red, and the river gives the span back after the channel clearance time, or once a boat seen in that time has left. In the first case the opening ends with no boat passing; in the second, the boat that was passing the signal as it turned red passes. A boat still waiting at the approach gets the next opening (D18). | the road is not closed for ever for a boat that never comes; the channel clearance time keeps the span from lowering on a boat that passed the signal as it turned red, whose `ChannelOccupied` the river has not yet received | grilling record, Q13, Q26; boat give-up, Q5, Q8, Q9 |
| D17 | The approach sensor reports occupancy, as the span's car sensor does: `ApproachOccupied` when the first boat arrives at the approach, `ApproachClear` when the last one leaves it, by passing the boat signal or by turning back. The approach ends at the boat signal, so a boat passing it leaves the approach before it enters the channel. | an arrival-only sensor forgets a boat still waiting after an opening, and a latched arrival cannot learn that a boat turned back; occupancy lets the river know whether a boat waits when an opening ends (issue #9) | [ADR-0006](docs/adr/0006-approach-sensor-reports-occupancy.md); boat give-up, Q4, Q10, Q11 |
| D18 | The river asks again at once when a boat waits; the road keeps its minimum open time. The river controller keeps whether a boat waits at the approach (`waiting`, from `ApproachOccupied` and `ApproachClear`, in every state); when it gives the span back it sends `Request` just before `Release` if a boat waits, and only `Release` otherwise. The span controller keeps a `Request` that comes while the river holds the span or the span lowers (`requested`), and once the span is down sends `Revoke` just before `Granted` to the road. The road controller starts `ROAD_MIN_OPEN` when it turns the road light green, keeps a `Revoke` that comes in `Closed`, `Reopening` or `MinOpen` (`revoked`), and closes when that time ends if it kept one. | one boat per opening, and cars get the road between openings (P9); a boat that arrived during an opening or stayed after a give-up is served (P8); P9 is about the road light, so it is decided by the road controller, which has it, as P1 is by the road (D11) and P2 by the river (D12); no component waits a worst case it cannot see, so a boat waits for the next opening only as long as the real movements and the minimum open time | grilling record, Q21; boat give-up, Q5, Q6, Q11; issue #9; span controller's wait, Q1, Q2, Q7, Q20; [ADR-0010](docs/adr/0010-road-keeps-its-minimum-open-time.md) |
| D19 | The movements' timeouts are the times of AS5: the road controller times each movement of the barriers with `BARRIER_TIME`, and the span controller each movement of the span with `SPAN_TIME`, from its command to its confirmation, each with its one timer (D15). A movement not confirmed by then is a fault (D6). | working devices never raise a false alarm (AS5); a slower movement is a fault, and the faulted controller keeps the span (D6). The airlock keeps a timeout (`MOVE_TIMEOUT`) above its typical travel time (`TRAVEL`); here AS5's times are already the worst case of a working device, above the fake hardware's travel times (TEST.md, `BARRIER_TRAVEL`, `SPAN_TRAVEL`) | issue #10; [ADR-0003](docs/adr/0003-faults-latch-and-keep-the-span.md); grilling record, Q8 (the movement timeouts were left to name); the airlock's P3 |
| D20 | When a transition sends two messages to one component, the one that component acts on comes last: the river sends `Request`, then `Release` (T24); the span controller sends `Revoke`, then `Granted` to the road (T34). The receiver keeps the first (T30, T31) and acts on the second. | every line of the log follows its cause, so the sender and the receiver never answer the pair at the same moment, and no expected log needs alternatives for the order of their lines (TEST.md, section 3.1) | span controller's wait, Q20; [ADR-0010](docs/adr/0010-road-keeps-its-minimum-open-time.md) |
