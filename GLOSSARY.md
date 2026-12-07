# Lift bridge

A lift bridge carries a road over a canal. Its span is shared between cars, which need it down, and boats, which need it raised.

## Language

### Traffic

**Car**:
Any road vehicle that crosses the bridge.
_Avoid_: vehicle, driver

**Boat**:
Any vessel on the canal. Every boat needs the span raised to pass under the bridge.
_Avoid_: ship, vessel, skipper

### The bridge

**Span**:
The movable part of the bridge that carries the road. It is down, raised, or moving between the two.
_Avoid_: deck, leaf, "open" or "closed" for the span (ambiguous: an open bridge is closed to cars)

**Span position**:
Where the span is: down, rising, raised or lowering. On a log, it is set by the last span message (SPEC.md, section 2.2).
_Avoid_: span state, span status

**Channel**:
The stretch of canal from the boat signal to past the span. A boat that passes the boat signal is in the channel.
_Avoid_: fairway, passage, waterway

**Approach**:
The stretch of canal before the bridge, where a boat waits for the boat signal. Boats come from one side only.
_Avoid_: queue, waiting area

**Clear**:
Said of the span when no car is on it, of the channel when no boat is in it, and of the approach when no boat waits at it.
_Avoid_: empty, free

**Barriers**:
The one road barrier at the entry end of the span. The road light and the start of the span sensor's zone sit on that same line ([ADR-0009](docs/adr/0009-span-sensor-starts-at-road-light.md)). The far end is the exit only: no light, no barrier, and no second sensor, so a car already on the span drives off while the barrier is down (A1, S5, S16, X7). The headword and the messages (`Barriers(Down)`, `BarriersUp`) stay plural ([ADR-0013](docs/adr/0013-cars-from-one-direction.md)).
_Avoid_: gates, booms

**Road light**:
The traffic light that lets cars onto the span: green or red only. It stands at the entry end of the span, on the line of the barrier and the start of the span sensor's zone, so a car that passes it is on the span.
_Avoid_: traffic light, road signal

**Road open**:
The road light is green and the barriers are up. **Road closed**: the road light is red and the barriers are down.
_Avoid_: bridge open, bridge closed

**Boat signal**:
The light that lets a boat pass under the span: green or red. It stands at the start of the channel, so a boat that passes it is in the channel.
_Avoid_: river light, boat light

### Controllers

**Road controller**:
The component in charge of the road side: the road light, the barriers, and the sensor that tells whether the span is clear.
_Avoid_: car controller, traffic controller

**River controller**:
The component in charge of the river side: the approach sensor, the boat signal, and the sensor that tells whether the channel is clear.
_Avoid_: boat controller, canal controller

**Span controller**:
The component that owns the span: it alone moves it, and it decides whether the road or the river holds it.
_Avoid_: coordinator, interlocker, bridge controller

### Sharing the span

**Holder**:
The side, road or river, currently allowed to use the span. The road is the holder at rest.
_Avoid_: owner

**Revoke**:
The span controller's demand that the road give the span back so that a boat can pass.
_Avoid_: preempt, close request

**Opening**:
One full cycle for one boat: the road closes, the span rises, the boat signal turns green, the span lowers, and the road reopens. The boat passes, unless the give-up time ends before it reaches the boat signal.
_Avoid_: lift, raise cycle, bridge opening

**Minimum open time**:
The least time the road stays open between two openings, so that cars still cross when boats keep coming.
_Avoid_: green time, road slot

**Give-up time**:
The longest the boat signal stays green with no boat entering the channel. When it ends, the signal turns red, and the opening ends with no boat passing, unless a boat passed the signal before it turned red; a boat still waiting at the approach gets the next opening.
_Avoid_: boat timeout, patience

### Faults

**Fault**:
The latched state of a component that commanded a movement and saw no confirmation in time. It lasts until restart.
_Avoid_: error, failure

**Alarm**:
The warning raised when a component enters a fault.
_Avoid_: siren
