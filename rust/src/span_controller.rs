//! The span controller, as an active object: its own thread, its own inbox
//! and its own timer. It owns the span: it alone moves it, and it decides
//! whether the road or the river holds it (D2, D3). The decisions are in
//! `SpanController::on_input`, which does no I/O, so it can be reviewed
//! against its state machine, M3 (SPEC.md, section 3.3); `run` receives
//! messages, asks it what to do, and does it.

use std::sync::mpsc::{Receiver, SyncSender};
use std::time::Instant;

use crate::messages::{Entry, Motion, RiverIn, RoadIn, Side, SpanHardwareIn, SpanIn, SpanOut};
use crate::run_context::{deadline_in, next, send, Next, RunContext};
use crate::timing::Timing;

/// The span controller's states (M3, SPEC.md, section 3.3). The holder is
/// part of the state: the road in `RoadHolds` and `Revoking`, the river in
/// `RiverHolds`; the span moves only in `Raising` and `Lowering` (D3).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum State {
    RoadHolds,  // the span down, the road its holder
    Revoking,   // the span down, waiting for the road's `Release`
    Raising,    // the span rising
    RiverHolds, // the span raised, the river its holder
    Lowering,   // the span lowering
    Fault,      // latched until restart: the span did not confirm in time (E3, D6)
}

/// The span controller's decisions: M3.
#[derive(Clone, Debug)]
pub struct SpanController {
    state: State,
    requested: bool, // whether a `Request` came in `RiverHolds` or `Lowering` (T30)
    timing: Timing,
}

impl SpanController {
    pub fn new(timing: Timing) -> Self {
        SpanController { state: State::RoadHolds, requested: false, timing }
    }

    pub fn state(&self) -> State {
        self.state
    }

    /// M3: given a message, the next state and what to do, in order. The span
    /// moves only between a `Release` and the next `Granted` (D3), and each
    /// movement is timed with `SPAN_TIME` (D19). A `Request` while the river
    /// holds the span or while it lowers is kept, and answered once the span
    /// is down (T30, T34, D18). Any other `Request` when the road does not hold
    /// the span, a `Release` from a side that does not hold it, and any other
    /// message with no transition, are ignored (D14).
    // Implements: P1, P2, P3, P11, P12, D2, D3, D6, D18, D19, D20, E3
    pub fn on_input(&mut self, input: SpanIn) -> Vec<SpanOut> {
        use SpanIn as In;
        use State::*;
        match (self.state, input) {
            // Implements: T13
            (RoadHolds, In::Request) => {
                self.state = Revoking;
                vec![SpanOut::Revoke]
            }
            // Implements: T14
            (Revoking, In::Release(Side::Road)) => {
                self.state = Raising;
                vec![SpanOut::Motor(Motion::Raise), SpanOut::StartTimer(self.timing.span_time)]
            }
            // Implements: T15
            (Raising, In::Raised) => {
                self.state = RiverHolds;
                vec![SpanOut::StopTimer, SpanOut::Granted(Side::River)]
            }
            // Implements: T16
            (RiverHolds, In::Release(Side::River)) => {
                self.state = Lowering;
                vec![SpanOut::Motor(Motion::Lower), SpanOut::StartTimer(self.timing.span_time)]
            }
            // Implements: T28 (E3: the span did not confirm raised)
            (Raising, In::Timeout) => {
                self.state = Fault;
                vec![SpanOut::Alarm]
            }
            // Implements: T29 (E3: the span did not confirm down)
            (Lowering, In::Timeout) => {
                self.state = Fault;
                vec![SpanOut::Alarm]
            }
            // Implements: T30 (internal: the `Request` is kept until the span is down)
            (RiverHolds | Lowering, In::Request) => {
                self.requested = true;
                vec![]
            }
            // Implements: T34 (`Revoke` before the `Granted` the road acts on, D20)
            (Lowering, In::Down) if self.requested => {
                self.requested = false;
                self.state = Revoking;
                vec![SpanOut::StopTimer, SpanOut::Revoke, SpanOut::Granted(Side::Road)]
            }
            // Implements: T17
            (Lowering, In::Down) => {
                self.state = RoadHolds;
                vec![SpanOut::StopTimer, SpanOut::Granted(Side::Road)]
            }
            _ => vec![], // ignored (D14); in `Fault`, everything is (D6, P12)
        }
    }
}

/// The span controller's thread. It is given its inbox, and the queues to
/// the road controller, the river controller and the span hardware, when it
/// starts. It logs every message it receives and sends, and keeps running
/// until the stop flag, in `Fault` too (C1, D14).
// Implements: C1, D5, D6, D8, D14, D15
pub fn run(
    timing: Timing,
    inbox: Receiver<SpanIn>,
    road: SyncSender<RoadIn>,
    river: SyncSender<RiverIn>,
    hardware: SyncSender<SpanHardwareIn>,
    context: &RunContext,
) {
    let mut machine = SpanController::new(timing);
    let mut deadline: Option<Instant> = None; // the span controller's timer (D15)
    while !context.stopped() {
        let input = match next(&inbox, &mut deadline) {
            Next::Message(input) => input,
            Next::Timeout => SpanIn::Timeout,
            Next::Idle => continue,
            Next::Closed => return,
        };
        context.log(Entry::SpanIn(input));
        for out in machine.on_input(input) {
            context.log(Entry::SpanOut(out));
            match out {
                SpanOut::Revoke => send(&road, RoadIn::Revoke, context),
                SpanOut::Granted(Side::Road) => send(&road, RoadIn::Granted, context),
                SpanOut::Granted(Side::River) => send(&river, RiverIn::Granted, context),
                SpanOut::Motor(motion) => send(&hardware, SpanHardwareIn::Motor(motion), context),
                SpanOut::Alarm => send(&hardware, SpanHardwareIn::Alarm, context),
                SpanOut::StartTimer(ms) => deadline = deadline_in(ms),
                SpanOut::StopTimer => deadline = None,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TIMING: Timing = Timing::SPEC;

    fn span_at(state: State) -> SpanController {
        let mut span = SpanController::new(TIMING);
        span.state = state;
        span
    }

    // Verifies: T13
    #[test]
    fn a_request_revokes_the_road() {
        let mut span = SpanController::new(TIMING);
        assert_eq!(span.on_input(SpanIn::Request), vec![SpanOut::Revoke]);
        assert_eq!(span.state(), State::Revoking);
    }

    // Verifies: T14
    #[test]
    fn the_roads_release_raises_the_span() {
        let mut span = span_at(State::Revoking);
        assert_eq!(span.on_input(SpanIn::Release(Side::Road)), vec![SpanOut::Motor(Motion::Raise), SpanOut::StartTimer(TIMING.span_time)]);
        assert_eq!(span.state(), State::Raising);
    }

    // Verifies: T15
    #[test]
    fn raised_grants_the_span_to_the_river() {
        let mut span = span_at(State::Raising);
        assert_eq!(span.on_input(SpanIn::Raised), vec![SpanOut::StopTimer, SpanOut::Granted(Side::River)]);
        assert_eq!(span.state(), State::RiverHolds);
    }

    // Verifies: T16
    #[test]
    fn the_rivers_release_lowers_the_span() {
        let mut span = span_at(State::RiverHolds);
        assert_eq!(span.on_input(SpanIn::Release(Side::River)), vec![SpanOut::Motor(Motion::Lower), SpanOut::StartTimer(TIMING.span_time)]);
        assert_eq!(span.state(), State::Lowering);
    }

    // Verifies: T17
    #[test]
    fn down_grants_the_span_back_to_the_road() {
        let mut span = span_at(State::Lowering);
        assert_eq!(span.on_input(SpanIn::Down), vec![SpanOut::StopTimer, SpanOut::Granted(Side::Road)]);
        assert_eq!(span.state(), State::RoadHolds);
    }

    /// A `Request` while the river holds the span, or while it lowers, is kept.
    // Verifies: T30, D18
    #[test]
    fn a_request_during_an_opening_is_kept() {
        for state in [State::RiverHolds, State::Lowering] {
            let mut span = span_at(state);
            assert_eq!(span.on_input(SpanIn::Request), vec![], "{state:?}");
            assert!(span.requested, "{state:?}");
            assert_eq!(span.state(), state);
        }
    }

    /// A `Request` while the span is being revoked or rising is ignored, not
    /// kept: only `RiverHolds` and `Lowering` keep one.
    // Verifies: T30, D14
    #[test]
    fn a_request_while_revoking_or_raising_is_ignored() {
        for state in [State::Revoking, State::Raising] {
            let mut span = span_at(state);
            assert_eq!(span.on_input(SpanIn::Request), vec![], "{state:?}");
            assert!(!span.requested, "{state:?}");
            assert_eq!(span.state(), state);
        }
    }

    /// Once the span is down, a kept `Request` is answered: `Revoke` before
    /// `Granted(Road)`, the message the road acts on last (D20).
    // Verifies: T34, D18, D20
    #[test]
    fn down_with_a_request_kept_revokes_the_road_at_once() {
        let mut span = span_at(State::Lowering);
        span.requested = true;
        assert_eq!(span.on_input(SpanIn::Down), vec![SpanOut::StopTimer, SpanOut::Revoke, SpanOut::Granted(Side::Road)]);
        assert!(!span.requested);
        assert_eq!(span.state(), State::Revoking);
    }

    /// E3: the span did not confirm in time, rising (T28) or lowering (T29).
    // Verifies: T28, T29, E3, D6
    #[test]
    fn a_span_movement_not_confirmed_in_time_is_a_fault() {
        for state in [State::Raising, State::Lowering] {
            let mut span = span_at(state);
            assert_eq!(span.on_input(SpanIn::Timeout), vec![SpanOut::Alarm], "{state:?}: the timer has just run out, no StopTimer");
            assert_eq!(span.state(), State::Fault, "{state:?}");
        }
    }

    /// In `Fault` the span controller keeps the span, sends nothing more, and
    /// ignores every message until restart: a late confirmation, a `Request`,
    /// a `Release`.
    // Verifies: P12, D6, D14
    #[test]
    fn fault_ignores_everything() {
        for input in [
            SpanIn::Request,
            SpanIn::Release(Side::Road),
            SpanIn::Release(Side::River),
            SpanIn::Raised,
            SpanIn::Down,
            SpanIn::Timeout,
        ] {
            let mut span = span_at(State::Fault);
            span.requested = true; // a `Request` kept in `Lowering` before T29 goes unanswered (S15)
            assert_eq!(span.on_input(input), vec![], "{input:?}");
            assert_eq!(span.state(), State::Fault, "{input:?}");
            assert!(span.requested, "{input:?}: no variable changes in Fault, and nothing answers the kept Request");
        }
    }

    /// A `Request` when the road does not hold the span, and a `Release`
    /// from a side that does not hold it, are ignored (D14).
    // Verifies: D14
    #[test]
    fn other_messages_are_ignored() {
        for (state, input) in [
            (State::RoadHolds, SpanIn::Release(Side::River)),
            (State::RoadHolds, SpanIn::Raised),
            (State::Revoking, SpanIn::Request),
            (State::Revoking, SpanIn::Release(Side::River)),
            (State::Raising, SpanIn::Down),
            (State::RiverHolds, SpanIn::Release(Side::Road)),
            (State::Lowering, SpanIn::Raised),
        ] {
            let mut span = span_at(state);
            assert_eq!(span.on_input(input), vec![], "{input:?} in {state:?}");
            assert_eq!(span.state(), state, "{input:?} in {state:?}");
        }
    }
}
