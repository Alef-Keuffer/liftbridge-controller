# Lift bridge controller: specification

This document specifies the context, requirements and design of a lift bridge controller, independently of the programming language. A test plan is provided in [TEST.md](TEST.md). The vocabulary is in [GLOSSARY.md](GLOSSARY.md), and the history of the decisions in [docs/adr/](docs/adr/) and [docs/grilling/](docs/grilling/); this document always shows the current state. To facilitate cross reference and traceability (including from code), every item has an id: J journeys, A and E flows, P properties, C constraints, AS assumptions, X exclusions, T transitions, D decisions; TEST.md adds S scenarios.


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
| River controller | the approach sensor, which sees a boat waiting; the sensor that tells whether the channel is clear of boats | the boat signal (green or red) |
| Span controller | the span's position sensors (down, raised) | the span motor (raise, lower); the alarm |

A component that commanded a movement (the barriers or the span) and saw no confirmation in time enters a fault and raises the alarm (D6).

The users are the cars on the road and the boats on the canal. They see the road light and the barriers, and the boat signal; they never talk to the controller directly, only through its sensors.


## 2. Requirements

### 2.1 Functional requirements

The users' journeys (J1, J2, …) and the alternative and exception flows that can happen in them (A1, E1, …), each with what the controller does.

### 2.2 Non-functional requirements: temporal properties

The temporal properties (P1, P2, …), each one sentence that can be checked on a log, with the hazard it guards against and its times as named values.

### 2.3 Main journey, as the users see it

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
| AS1 | Cars obey the road light: no car enters the span while the light is red. |
| AS2 | Boats obey the boat signal: no boat enters the channel while the signal is red. |
| AS3 | The system starts at rest: the span is down, the road is open, the boat signal is red, and no car or boat is on the span or in the channel. |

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


## 3. Design

### 3.1 Structure

The structural diagram, the table of the messages, and how the span is requested, granted and released.

### 3.2 Main scenario with internal interactions (S1)

### 3.3 State machines

### 3.4 Implementation modules

### 3.5 Summary of design decisions

#### Summary of design decisions and their rationale

| # | Decision | Rationale | Source |
|---|---|---|---|
| D1 | The controller is three active objects (road controller, river controller, span controller), each with its own thread and one bounded, blocking inbox that receives the messages of all its senders; they share no memory and only exchange messages. | no data races; each component can be understood and reviewed alone | the brief's reference architecture; the airlock's D1 |
| D2 | The span controller drives the span: it alone commands the span motor and reads the span's position sensors. The road controller has the road light, the barriers and the sensor that tells whether the span is clear; the river controller has the approach sensor, the boat signal and the channel sensor. | the brief gives the river controller only the boat signals, and the span to one component; "the span moves only while the road is closed and the span is clear" stays in one state machine | [ADR-0001](docs/adr/0001-span-controller-drives-the-span.md) |
| D3 | The road is the holder of the span at rest. When a boat waits, the river controller sends `Request`; the span controller sends `Revoke` to the road, which answers `Release` once it is closed and the span is clear; the span rises and `Granted` goes to the river. After the boat, the river sends `Release` once the channel is clear; the span lowers and `Granted` goes back to the road. | a real bridge keeps its road open at rest; one lock vocabulary (`Request`, `Granted`, `Release`, plus `Revoke`) for both sides, so one protocol to specify and review | [ADR-0002](docs/adr/0002-road-holds-the-span-by-default.md) |
| D4 | The hardware is part of the system, faked by threads; the cars and boats talk only to it. | real devices replace the fake with no other change; the environment never decides for the controller | the airlock's D3 |
| D5 | Each component decides in a function with no I/O, threads or clock; its thread does what was decided. | each decision function can be reviewed against its state machine line by line | the airlock's D4 |
| D6 | A component whose commanded movement is not confirmed in time enters a fault: it latches it, raises the alarm, keeps the span, and ignores everything until restart. | safety before service: keeping the span freezes the other side with no broadcast message; every bounded response holds "unless a fault occurs first" | [ADR-0003](docs/adr/0003-faults-latch-and-keep-the-span.md) |
| D7 | Boats come from one direction only, and one boat passes per opening. | a small, explicitly simplified model with thorough tests: no second approach and signal, no ordering between sides, no boat-vs-boat race | [ADR-0004](docs/adr/0004-boats-from-one-direction.md) |
| D8 | Every message is logged with its time, internal ones included, in the exact text this document fixes. | the tests check the whole system, the protocol between components included; every implementation shares the same expected logs | the airlock's D8; grilling record, Q10 |
| D9 | The components' times are parameters, given when the system starts; the controller uses only the real clock. | the tests run faster by giving shorter times; the times can be calibrated without changing the code | the airlock's D9 |
| D10 | Every actual log is checked whole against the safety properties twice: by a shared Python checker next to tracecheck, and by each implementation's own check; the two must agree. | a gap (`...`) in an expected log can hide a violation; a disagreement between the two checkers is itself a finding | [ADR-0005](docs/adr/0005-shared-safety-checker.md) |
