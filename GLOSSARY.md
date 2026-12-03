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
The stretch of canal under the span.
_Avoid_: fairway, passage, waterway

**Approach**:
The stretch of canal before the bridge, where a boat waits for the boat signal. Boats come from one side only.
_Avoid_: queue, waiting area

**Clear**:
Said of the span when no car is on it, of the channel when no boat is in it, and of the approach when no boat waits at it.
_Avoid_: empty, free

**Barriers**:
The road gates at both ends of the span. They move and are confirmed together, as one.
_Avoid_: gates, booms

**Road light**:
The traffic light that lets cars onto the span: green or red only. It stands at the span's edge, on the line of the barriers, so a car that passes it is on the span.
_Avoid_: traffic light, road signal

**Road open**:
The road light is green and the barriers are up. **Road closed**: the road light is red and the barriers are down.
_Avoid_: bridge open, bridge closed

**Boat signal**:
The light that lets a boat pass under the span: green or red.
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
The longest the boat signal stays green with no boat entering the channel. When it ends, the signal turns red, and the opening ends with no boat passing, unless a boat was already passing the signal as it turned red; a boat still waiting at the approach gets the next opening.
_Avoid_: boat timeout, patience

**Channel clearance time**:
The wait after the boat signal turns red at the end of the give-up time before the channel is trusted to be clear, so that a boat that was passing the signal as it turned red has reached the channel.
_Avoid_: grace period

### Faults

**Fault**:
The latched state of a component that commanded a movement and saw no confirmation in time. It lasts until restart.
_Avoid_: error, failure

**Alarm**:
The warning raised when a component enters a fault.
_Avoid_: siren
