//! The required times of SPEC.md, section 2.2, with the names and values of
//! its table, and the controllers' times, given when the bridge starts (D9).

use crate::Millis;

// Assumptions on the environment (AS4, AS5); the movements' times are also
// the controllers' timeouts (D19).
pub const BARRIER_TIME: Millis = 5_000;
pub const SPAN_TIME: Millis = 20_000;
pub const CROSSING_TIME: Millis = 10_000;

// Required times, built from those as SPEC.md builds them.
pub const BOAT_WAIT_LIMIT: Millis = max(BARRIER_TIME, CROSSING_TIME) + SPAN_TIME;
pub const ROAD_REOPEN_LIMIT: Millis = SPAN_TIME + BARRIER_TIME;
pub const BOAT_GIVE_UP: Millis = 20_000;
pub const ROAD_MIN_OPEN: Millis = 30_000;
pub const NEXT_BOAT_LIMIT: Millis = ROAD_REOPEN_LIMIT + ROAD_MIN_OPEN + BOAT_WAIT_LIMIT;

/// Milliseconds per second: `speed` must divide it, so that every required
/// time, a whole number of seconds, divides exactly (TEST.md, section 3.4).
pub const MILLIS_PER_SECOND: Millis = 1_000;

const fn max(a: Millis, b: Millis) -> Millis {
    if a > b {
        a
    } else {
        b
    }
}

// The values of SPEC.md's table: a change there, or here, fails the build.
const _: () = assert!(BOAT_WAIT_LIMIT == 30_000);
const _: () = assert!(ROAD_REOPEN_LIMIT == 25_000);
const _: () = assert!(NEXT_BOAT_LIMIT == 85_000);

/// The controllers' times, given when the bridge starts. A real bridge uses
/// `Timing::SPEC`; a test driver gives `Timing::SPEC.faster(speed)`, to run
/// faster than real time (D9).
// Implements: D9, D19
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Timing {
    pub barrier_time: Millis,  // road controller: the barrier's movement timeout (T3, T7, T26, T27, T32)
    pub span_time: Millis,     // span controller: the span's movement timeout (T14, T16, T28, T29)
    pub boat_give_up: Millis,  // river controller: the longest the boat signal stays green (T10, T18)
    pub road_min_open: Millis, // road controller: the minimum open time (T8, T32, T33)
}

impl Timing {
    pub const SPEC: Timing =
        Timing { barrier_time: BARRIER_TIME, span_time: SPAN_TIME, boat_give_up: BOAT_GIVE_UP, road_min_open: ROAD_MIN_OPEN };

    /// These times divided by `speed`, exactly: `speed` must divide 1000, and
    /// every required time is a whole number of seconds (TEST.md, section 3.4).
    pub fn faster(self, speed: Millis) -> Timing {
        assert!(speed > 0 && MILLIS_PER_SECOND.is_multiple_of(speed), "speed must divide 1000, not {speed}");
        Timing {
            barrier_time: self.barrier_time / speed,
            span_time: self.span_time / speed,
            boat_give_up: self.boat_give_up / speed,
            road_min_open: self.road_min_open / speed,
        }
    }
}
