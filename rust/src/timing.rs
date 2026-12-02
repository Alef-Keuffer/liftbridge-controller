//! The required times of SPEC.md, section 2.2, with the names and values of
//! its table, and the controllers' times, given when the bridge starts (D9).

use crate::Millis;

// Assumptions on the environment (AS4, AS5, AS6, AS7).
pub const BARRIER_TIME: Millis = 5_000;
pub const SPAN_TIME: Millis = 20_000;
pub const CROSSING_TIME: Millis = 10_000;
pub const CLEARANCE_TIME: Millis = 3_000;
pub const CHANNEL_CLEARANCE: Millis = 5_000;

// Required times, built from those as SPEC.md builds them.
pub const BOAT_WAIT_LIMIT: Millis = CLEARANCE_TIME + max(BARRIER_TIME, CROSSING_TIME) + SPAN_TIME;
pub const ROAD_REOPEN_LIMIT: Millis = SPAN_TIME + BARRIER_TIME;
pub const BOAT_GIVE_UP: Millis = 20_000;
pub const GIVE_UP_REOPEN_LIMIT: Millis = CHANNEL_CLEARANCE + SPAN_TIME + BARRIER_TIME;
pub const ROAD_MIN_OPEN: Millis = 30_000;
pub const NEXT_OPENING_DELAY: Millis = ROAD_REOPEN_LIMIT + ROAD_MIN_OPEN;
pub const NEXT_BOAT_LIMIT: Millis = NEXT_OPENING_DELAY + BOAT_WAIT_LIMIT;

const fn max(a: Millis, b: Millis) -> Millis {
    if a > b {
        a
    } else {
        b
    }
}

// The values of SPEC.md's table: a change there, or here, fails the build.
const _: () = assert!(BOAT_WAIT_LIMIT == 33_000);
const _: () = assert!(ROAD_REOPEN_LIMIT == 25_000);
const _: () = assert!(GIVE_UP_REOPEN_LIMIT == 30_000);
const _: () = assert!(NEXT_OPENING_DELAY == 55_000);
const _: () = assert!(NEXT_BOAT_LIMIT == 88_000);

/// The controllers' times, given when the bridge starts. A real bridge uses
/// `Timing::SPEC`; a test driver may give shorter times, to run faster than
/// real time (D9).
// Implements: D9
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Timing {
    pub clearance_time: Millis,     // road controller: from the red to the barriers going down (T3, T21)
    pub boat_give_up: Millis,       // river controller: the longest the boat signal stays green (T10, T18)
    pub channel_clearance: Millis,  // river controller: the wait after a give-up's red (T18, T20)
    pub next_opening_delay: Millis, // river controller: the wait after giving the span back (T12, T20)
}

impl Timing {
    pub const SPEC: Timing = Timing {
        clearance_time: CLEARANCE_TIME,
        boat_give_up: BOAT_GIVE_UP,
        channel_clearance: CHANNEL_CLEARANCE,
        next_opening_delay: NEXT_OPENING_DELAY,
    };
}
