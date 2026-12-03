# The span sensor starts at the road light, so the road needs no clearance time

The road light, the barriers and the start of the span sensor's zone sit on one line at the span's edge: a car that passes the light is on the span, and the sensor sees it at once. The road light turns red and the barriers go down at once, with no clearance time; `CLEARANCE_TIME`, AS7, P10, the road's `Clearing` state and T21 are withdrawn. A car that passed the light just before the red cannot go unseen: the road hardware is one thread with one queue to the road controller, so its `SpanOccupied` reaches the road before the `BarriersDown` that follows the red, and the road gives the span back only after `BarriersDown` and once the span is clear (D11).

This reverses the clearance time of the initial decisions (Q22) and of issue #9. The river keeps its channel clearance time (`CHANNEL_CLEARANCE`, boat give-up, Q9), and the asymmetry is deliberate: the river gives the span back on its own give-up `Timeout`, which has no order with the channel sensor's messages, whereas the road waits for a message from the same thread as its car sensor.

We rejected lowering the barriers only once the span is clear: a `SpanOccupied` still on its way leaves the same race, only shorter, and the road's state machine would be reordered for nothing. The barriers may therefore start down while a car that passed the light just before the red is under them; real barriers stop on an obstruction, and that is excluded from the model (X10), as cars breaking through the barriers are (X7).

The river's half of this decision is superseded by [ADR-0011](0011-channel-starts-at-boat-signal.md): the channel now starts at the boat signal, and the river waits for the signal's red as the road waits for `BarriersDown`.
