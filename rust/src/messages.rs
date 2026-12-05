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

/// Where the barriers are told to go.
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
    BarriersDown, // from the barriers' confirmation
    BarriersUp,   // from the barriers' confirmation
    Revoke,       // from the span controller: give the span back
    Granted,      // from the span controller: the road holds the span again
    Timeout,      // from the road controller's own timer
}

/// What the road controller decides to do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoadOut {
    Light(Light),       // to the road hardware: set the road light
    Barriers(Barriers), // to the road hardware: start moving the barriers
    Release,            // to the span controller
    StartTimer(Millis), // replaces any running timer
    StopTimer,
}

/// Messages the river controller receives.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RiverIn {
    ApproachOccupied, // from the approach sensor: the first boat has arrived at the approach
    ApproachClear,    // from the approach sensor: the last boat has left it
    ChannelOccupied,  // from the channel sensor: a boat has entered the channel
    ChannelClear,     // from the channel sensor: the last boat has left it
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
}

/// What the span controller decides to do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SpanOut {
    Revoke,         // to the road controller
    Granted(Side),  // to the side that now holds the span
    Motor(Motion),  // to the span hardware: start moving the span
}

/// Messages the road hardware receives: commands from the road controller,
/// and what the cars do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoadHardwareIn {
    Light(Light),       // from the road controller
    Barriers(Barriers), // from the road controller
    Enter,              // from a car: it drives onto the span
    Leave,              // from a car: it drives off the span
}

/// Messages the river hardware receives: commands from the river controller,
/// and what the boats do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RiverHardwareIn {
    Signal(Light), // from the river controller
    Arrive,        // from a boat: it reaches the approach
    Depart,        // from a boat: it leaves the approach, by passing the boat signal or by turning back
    Enter,         // from a boat: it enters the channel
    Leave,         // from a boat: it leaves the channel
}

/// Messages the span hardware receives.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SpanHardwareIn {
    Motor(Motion), // from the span controller
}

/// What the cars and boats see: the road light and the boat signal (the
/// `Green` and `Red` of SPEC.md's table of the messages). Not logged.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Seen {
    RoadLight(Light),  // from the road hardware, to the cars
    BoatSignal(Light), // from the river hardware, to the boats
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

    /// The log text is exactly that of SPEC.md's table of the messages.
    // Verifies: D8
    #[test]
    fn entries_print_as_in_the_table_of_the_messages() {
        let cases = [
            (Entry::RoadIn(RoadIn::SpanOccupied), "In(Road, SpanOccupied)"),
            (Entry::RoadIn(RoadIn::BarriersDown), "In(Road, BarriersDown)"),
            (Entry::RoadIn(RoadIn::Timeout), "In(Road, Timeout)"),
            (Entry::RoadOut(RoadOut::Light(Light::Red)), "Out(Road, Light(Red))"),
            (Entry::RoadOut(RoadOut::Barriers(Barriers::Down)), "Out(Road, Barriers(Down))"),
            (Entry::RoadOut(RoadOut::Release), "Out(Road, Release)"),
            (Entry::RoadOut(RoadOut::StartTimer(3000)), "Out(Road, StartTimer(3000))"),
            (Entry::RiverIn(RiverIn::ApproachOccupied), "In(River, ApproachOccupied)"),
            (Entry::RiverIn(RiverIn::ChannelClear), "In(River, ChannelClear)"),
            (Entry::RiverOut(RiverOut::Signal(Light::Green)), "Out(River, Signal(Green))"),
            (Entry::RiverOut(RiverOut::Request), "Out(River, Request)"),
            (Entry::RiverOut(RiverOut::StartTimer(55000)), "Out(River, StartTimer(55000))"),
            (Entry::RiverOut(RiverOut::StopTimer), "Out(River, StopTimer)"),
            (Entry::SpanIn(SpanIn::Raised), "In(Span, Raised)"),
            (Entry::SpanIn(SpanIn::Release(Side::River)), "In(Span, Release(River))"),
            (Entry::SpanOut(SpanOut::Revoke), "Out(Span, Revoke)"),
            (Entry::SpanOut(SpanOut::Granted(Side::Road)), "Out(Span, Granted(Road))"),
            (Entry::SpanOut(SpanOut::Motor(Motion::Raise)), "Out(Span, Motor(Raise))"),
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
        assert!(Entry::RoadIn(RoadIn::Revoke).is_received_copy());
        assert!(Entry::RoadIn(RoadIn::Granted).is_received_copy());
        assert!(Entry::RiverIn(RiverIn::Granted).is_received_copy());
        assert!(!Entry::SpanIn(SpanIn::Raised).is_received_copy());
        assert!(!Entry::RiverOut(RiverOut::Request).is_received_copy());
        assert!(!Entry::RoadIn(RoadIn::SpanClear).is_received_copy());
    }
}
