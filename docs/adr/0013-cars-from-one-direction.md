# Cars come from one direction only

The road has one entry. The road light, the one barrier, and the start of the span sensor's zone sit on one line at that end of the span ([ADR-0009](0009-span-sensor-starts-at-road-light.md)). The far end is where a car already on the span leaves: no light, no barrier, and no second sensor. Leaving while the barrier is down is not breaking through it (`A1`, `S5`, `S16`, `X7`).

Cars from both directions would need a second light and a second barrier, an ordering between the ends, and a car-vs-car race. One `Light` command cannot say what a far entry does, so entry-side half-barriers at both ends do not specify the bridge they were meant to describe (physical and fault model, Q1, superseded by [single-entry car geometry](../grilling/2026-12-06-single-entry-car-geometry.md)). Full barriers across both ends would stop that car from leaving unless it broke through (`X7`), or the road would have to wait until the span was clear before lowering, which ADR-0009 rejected. We chose the same small model as for boats (`C7`, `D7`, [ADR-0004](0004-boats-from-one-direction.md)).

The name stays **Barriers**: one command and one confirmation, as `M1` and `model/LiftBridge.tla` already have. Adding the other direction later means a second light, a second barrier, and a change to `M1`.
