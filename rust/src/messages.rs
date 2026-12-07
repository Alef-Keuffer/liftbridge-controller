//! Every message between the objects of SPEC.md, section 3.1, and every entry
//! of the event log. Message names are the names of SPEC.md's table of the
//! messages, so the log prints them as the expected logs in `../scenarios/`
//! write them, such as `Out(Road, Light(Red))` or `In(Span, Release(River))`.
//! It uses no other module (only `Millis`, from `lib.rs`): the others use it,
//! and the components depend on each other only through it.

use std::fmt;

use crate::Millis;

/// The two sides that can hold the span (glossary: **Holder**).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Side {
    Road,
    River,
}

/// The colour of the road light and of the boat signal: green or red only (C5).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Light {
    Red,
    Green,
}

/// Where the barrier is told to go (C4).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Barriers {
    Down,
    Up,
}

/// Where the span motor is told to move the span.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Motion {
    Raise,
    Lower,
}

/// Messages the road controller receives.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoadIn {
    SpanOccupied, // from the span's car sensor: the first car has driven onto the span
    SpanClear,    // from the span's car sensor: the last car has driven off it
    BarriersDown, // from the barrier's confirmation
    BarriersUp,   // from the barrier's confirmation
    Revoke,       // from the span controller: give the span back
    Granted,      // from the span controller: the road holds the span again
    Timeout,      // from the road controller's own timer
}

/// What the road controller decides to do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoadOut {
    Light(Light),       // to the road hardware: set the road light
    Barriers(Barriers), // to the road hardware: start moving the barrier
    Alarm,              // to the road hardware: the barrier did not confirm in time (E2)
    Release,            // to the span controller
    StartTimer(Millis), // replaces any running timer
    StopTimer,
}

/// Messages the river controller receives.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RiverIn {
    ApproachOccupied, // from the approach sensor: the first boat has arrived at the approach
    ApproachClear,    // from the approach sensor: the last boat has left it
    ChannelOccupied,  // from the channel sensor: the first boat has entered the channel
    ChannelClear,     // from the channel sensor: the last boat has left it
    SignalRed,        // from the boat signal: its red is confirmed
    Granted,          // from the span controller: the river holds the span
    Timeout,          // from the river controller's own timer
}

/// What the river controller decides to do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RiverOut {
    Signal(Light),      // to the river hardware: set the boat signal
    Request,            // to the span controller
    Release,            // to the span controller
    StartTimer(Millis), // replaces any running timer
    StopTimer,
}

/// Messages the span controller receives.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SpanIn {
    Request,       // from the river controller
    Release(Side), // from the holder
    Raised,        // from the span's position sensors
    Down,          // from the span's position sensors
    Timeout,       // from the span controller's own timer
}

/// What the span controller decides to do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SpanOut {
    Revoke,             // to the road controller
    Granted(Side),      // to the side that now holds the span
    Motor(Motion),      // to the span hardware: start moving the span
    Alarm,              // to the span hardware: the span did not confirm in time (E3)
    StartTimer(Millis), // replaces any running timer
    StopTimer,
}

/// Messages the road hardware receives: commands from the road controller,
/// and what the cars do (not logged).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoadHardwareIn {
    Light(Light),       // from the road controller
    Barriers(Barriers), // from the road controller
    Alarm,              // from the road controller: warning-only
    Enter,              // from a car: it tries to drive onto the span
    Leave,              // from a car: it drives off the far end of the span
}

/// Messages the river hardware receives: commands from the river controller,
/// and what the boats do (not logged).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RiverHardwareIn {
    Signal(Light), // from the river controller
    Arrive,        // from a boat: it reaches the approach
    TurnBack,      // from a boat at the approach: it turns back
    Pass,          // from a boat at the approach: it tries to pass the boat signal
    Leave,         // from a boat: it leaves the channel
}

/// Messages the span hardware receives.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SpanHardwareIn {
    Motor(Motion), // from the span controller
    Alarm,         // from the span controller: warning-only
}

/// What the road hardware tells the cars (not logged).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoadReply {
    Green,   // the road light turned green
    Red,     // the road light turned red
    Entered, // the car's `Enter` was accepted: it is on the span
    Stopped, // the car's `Enter` met a red road light: it waits
}

/// What the river hardware tells the boats (not logged).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RiverReply {
    Green,   // the boat signal turned green
    Red,     // the boat signal turned red
    Passed,  // the boat's `Pass` was accepted: it is in the channel
    Stopped, // the boat's `Pass` met a red boat signal: it waits
}

/// One logged message: received (`In`) or sent (`Out`) by one controller.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Entry {
    RoadIn(RoadIn),
    RoadOut(RoadOut),
    RiverIn(RiverIn),
    RiverOut(RiverOut),
    SpanIn(SpanIn),
    SpanOut(SpanOut),
}

impl Entry {
    /// Whether this is the received copy of a message between two
    /// controllers, which the actual log leaves out: that message is logged
    /// once, as sent (SPEC.md, section 3.1).
    pub fn is_received_copy(&self) -> bool {
        matches!(
            self,
            Entry::RoadIn(RoadIn::Revoke | RoadIn::Granted)
                | Entry::RiverIn(RiverIn::Granted)
                | Entry::SpanIn(SpanIn::Request | SpanIn::Release(_))
        )
    }
}

/// The log text of SPEC.md's table of the messages: `In(<controller>, …)` or
/// `Out(<controller>, …)`.
// Implements: D8
impl fmt::Display for Entry {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Entry::RoadIn(m) => write!(f, "In(Road, {m:?})"),
            Entry::RoadOut(m) => write!(f, "Out(Road, {m:?})"),
            Entry::RiverIn(m) => write!(f, "In(River, {m:?})"),
            Entry::RiverOut(m) => write!(f, "Out(River, {m:?})"),
            Entry::SpanIn(m) => write!(f, "In(Span, {m:?})"),
            Entry::SpanOut(m) => write!(f, "Out(Span, {m:?})"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Every logged message prints exactly as SPEC.md's table of the messages
    /// writes it.
    // Verifies: D8
    #[test]
    fn every_entry_prints_as_in_the_table_of_the_messages() {
        let cases = [
            (Entry::RoadIn(RoadIn::SpanOccupied), "In(Road, SpanOccupied)"),
            (Entry::RoadIn(RoadIn::SpanClear), "In(Road, SpanClear)"),
            (Entry::RoadIn(RoadIn::BarriersDown), "In(Road, BarriersDown)"),
            (Entry::RoadIn(RoadIn::BarriersUp), "In(Road, BarriersUp)"),
            (Entry::RoadIn(RoadIn::Revoke), "In(Road, Revoke)"),
            (Entry::RoadIn(RoadIn::Granted), "In(Road, Granted)"),
            (Entry::RoadIn(RoadIn::Timeout), "In(Road, Timeout)"),
            (Entry::RoadOut(RoadOut::Light(Light::Red)), "Out(Road, Light(Red))"),
            (Entry::RoadOut(RoadOut::Light(Light::Green)), "Out(Road, Light(Green))"),
            (Entry::RoadOut(RoadOut::Barriers(Barriers::Down)), "Out(Road, Barriers(Down))"),
            (Entry::RoadOut(RoadOut::Barriers(Barriers::Up)), "Out(Road, Barriers(Up))"),
            (Entry::RoadOut(RoadOut::Alarm), "Out(Road, Alarm)"),
            (Entry::RoadOut(RoadOut::Release), "Out(Road, Release)"),
            (Entry::RoadOut(RoadOut::StartTimer(5000)), "Out(Road, StartTimer(5000))"),
            (Entry::RoadOut(RoadOut::StopTimer), "Out(Road, StopTimer)"),
            (Entry::RiverIn(RiverIn::ApproachOccupied), "In(River, ApproachOccupied)"),
            (Entry::RiverIn(RiverIn::ApproachClear), "In(River, ApproachClear)"),
            (Entry::RiverIn(RiverIn::ChannelOccupied), "In(River, ChannelOccupied)"),
            (Entry::RiverIn(RiverIn::ChannelClear), "In(River, ChannelClear)"),
            (Entry::RiverIn(RiverIn::SignalRed), "In(River, SignalRed)"),
            (Entry::RiverIn(RiverIn::Granted), "In(River, Granted)"),
            (Entry::RiverIn(RiverIn::Timeout), "In(River, Timeout)"),
            (Entry::RiverOut(RiverOut::Signal(Light::Green)), "Out(River, Signal(Green))"),
            (Entry::RiverOut(RiverOut::Signal(Light::Red)), "Out(River, Signal(Red))"),
            (Entry::RiverOut(RiverOut::Request), "Out(River, Request)"),
            (Entry::RiverOut(RiverOut::Release), "Out(River, Release)"),
            (Entry::RiverOut(RiverOut::StartTimer(20000)), "Out(River, StartTimer(20000))"),
            (Entry::RiverOut(RiverOut::StopTimer), "Out(River, StopTimer)"),
            (Entry::SpanIn(SpanIn::Request), "In(Span, Request)"),
            (Entry::SpanIn(SpanIn::Release(Side::Road)), "In(Span, Release(Road))"),
            (Entry::SpanIn(SpanIn::Release(Side::River)), "In(Span, Release(River))"),
            (Entry::SpanIn(SpanIn::Raised), "In(Span, Raised)"),
            (Entry::SpanIn(SpanIn::Down), "In(Span, Down)"),
            (Entry::SpanIn(SpanIn::Timeout), "In(Span, Timeout)"),
            (Entry::SpanOut(SpanOut::Revoke), "Out(Span, Revoke)"),
            (Entry::SpanOut(SpanOut::Granted(Side::River)), "Out(Span, Granted(River))"),
            (Entry::SpanOut(SpanOut::Granted(Side::Road)), "Out(Span, Granted(Road))"),
            (Entry::SpanOut(SpanOut::Motor(Motion::Raise)), "Out(Span, Motor(Raise))"),
            (Entry::SpanOut(SpanOut::Motor(Motion::Lower)), "Out(Span, Motor(Lower))"),
            (Entry::SpanOut(SpanOut::Alarm), "Out(Span, Alarm)"),
            (Entry::SpanOut(SpanOut::StartTimer(20000)), "Out(Span, StartTimer(20000))"),
            (Entry::SpanOut(SpanOut::StopTimer), "Out(Span, StopTimer)"),
        ];
        for (entry, text) in cases {
            assert_eq!(entry.to_string(), text);
        }
    }

    /// Messages between controllers are kept once, as sent.
    // Verifies: D8
    #[test]
    fn received_copies_are_the_messages_between_controllers() {
        assert!(Entry::SpanIn(SpanIn::Request).is_received_copy());
        assert!(Entry::SpanIn(SpanIn::Release(Side::Road)).is_received_copy());
        assert!(Entry::SpanIn(SpanIn::Release(Side::River)).is_received_copy());
        assert!(Entry::RoadIn(RoadIn::Revoke).is_received_copy());
        assert!(Entry::RoadIn(RoadIn::Granted).is_received_copy());
        assert!(Entry::RiverIn(RiverIn::Granted).is_received_copy());
        assert!(!Entry::SpanIn(SpanIn::Raised).is_received_copy());
        assert!(!Entry::SpanIn(SpanIn::Timeout).is_received_copy());
        assert!(!Entry::RiverIn(RiverIn::SignalRed).is_received_copy());
        assert!(!Entry::RiverOut(RiverOut::Request).is_received_copy());
        assert!(!Entry::RoadIn(RoadIn::SpanClear).is_received_copy());
    }
}
