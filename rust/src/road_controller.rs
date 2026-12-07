//! The road controller, as an active object: its own thread, its own inbox
//! and its own timer. The decisions are in `RoadController::on_input`, which
//! does no I/O, so it can be reviewed against its state machine, M1 (SPEC.md,
//! section 3.3); `run` receives messages, asks it what to do, and does it.

use std::sync::mpsc::{Receiver, SyncSender};
use std::time::Instant;

use crate::messages::{Barriers, Entry, Light, RoadHardwareIn, RoadIn, RoadOut, Side, SpanIn};
use crate::run_context::{deadline_in, next, send, Next, RunContext};
use crate::timing::Timing;

/// The road controller's states (M1, SPEC.md, section 3.3).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum State {
    Open,         // the road open, for longer than its minimum open time, or since the start
    Closing,      // the road light red, the barrier going down
    WaitingClear, // the barrier down, a car still on the span (A1)
    Closed,       // the road closed, the span given back
    Reopening,    // the barrier going up
    MinOpen,      // the road open, for less than its minimum open time
    Fault,        // latched until restart: the barrier did not confirm in time (E2, D6)
}

/// The road controller's decisions: M1.
#[derive(Clone, Debug)]
pub struct RoadController {
    state: State,
    clear: bool,   // whether the span is clear of cars (true at the start, AS3)
    revoked: bool, // whether a `Revoke` came in `Closed`, `Reopening` or `MinOpen` (T31)
    timing: Timing,
}

impl RoadController {
    pub fn new(timing: Timing) -> Self {
        RoadController { state: State::Open, clear: true, revoked: false, timing }
    }

    pub fn state(&self) -> State {
        self.state
    }

    /// M1: given a message, the next state and what to do, in order. The road
    /// gives the span back only once the barrier is down and the span is clear
    /// (D11), and opens the road only once the barrier is up (D13, P14). A
    /// message with no transition in the current state is ignored (D14).
    // Implements: P1, P9, P11, P12, P14, D6, D11, D13, D18, D19, D20, A1, E2
    pub fn on_input(&mut self, input: RoadIn) -> Vec<RoadOut> {
        use RoadIn as In;
        use State::*;
        match (self.state, input) {
            // Implements: T1 (internal, in every state M1 draws it in)
            (Open | Closing | Closed | Reopening | MinOpen, In::SpanOccupied) => {
                self.clear = false;
                vec![]
            }
            // Implements: T2 (internal, in every state M1 draws it in)
            (Open | Closing | Closed | Reopening | MinOpen, In::SpanClear) => {
                self.clear = true;
                vec![]
            }
            // Implements: T3
            (Open, In::Revoke) => self.close(),
            // Implements: T4
            (Closing, In::BarriersDown) if self.clear => {
                self.state = Closed;
                vec![RoadOut::StopTimer, RoadOut::Release]
            }
            // Implements: T5
            (Closing, In::BarriersDown) => {
                self.state = WaitingClear;
                vec![RoadOut::StopTimer]
            }
            // Implements: T6
            (WaitingClear, In::SpanClear) => {
                self.clear = true;
                self.state = Closed;
                vec![RoadOut::Release]
            }
            // Implements: T7
            (Closed, In::Granted) => {
                self.state = Reopening;
                vec![RoadOut::Barriers(Barriers::Up), RoadOut::StartTimer(self.timing.barrier_time)]
            }
            // Implements: T8
            (Reopening, In::BarriersUp) => {
                self.state = MinOpen;
                vec![RoadOut::StopTimer, RoadOut::Light(Light::Green), RoadOut::StartTimer(self.timing.road_min_open)]
            }
            // Implements: T26 (E2: the barrier did not confirm going down)
            (Closing, In::Timeout) => {
                self.state = Fault;
                vec![RoadOut::Alarm]
            }
            // Implements: T27 (E2: the barrier did not confirm going up)
            (Reopening, In::Timeout) => {
                self.state = Fault;
                vec![RoadOut::Alarm]
            }
            // Implements: T31 (internal: the `Revoke` is kept until the road has been open its minimum time)
            (Closed | Reopening | MinOpen, In::Revoke) => {
                self.revoked = true;
                vec![]
            }
            // Implements: T32 (T3's actions)
            (MinOpen, In::Timeout) if self.revoked => {
                self.revoked = false;
                self.close()
            }
            // Implements: T33
            (MinOpen, In::Timeout) => {
                self.state = Open;
                vec![]
            }
            _ => vec![], // ignored (D14); in `Fault`, everything is (D6, P12)
        }
    }

    /// The road closes, on T3 and T32 alike: the road light turns red and the
    /// barrier starts down at once (A3, ADR-0009), timed with `BARRIER_TIME`
    /// (D19).
    fn close(&mut self) -> Vec<RoadOut> {
        self.state = State::Closing;
        vec![RoadOut::Light(Light::Red), RoadOut::Barriers(Barriers::Down), RoadOut::StartTimer(self.timing.barrier_time)]
    }
}

/// The road controller's thread. It is given its inbox, and the queues to
/// the span controller and to the road hardware, when it starts. It logs
/// every message it receives and sends, and keeps running until the stop
/// flag, in `Fault` too (C1, D14).
// Implements: C1, D5, D6, D8, D14, D15
pub fn run(
    timing: Timing,
    inbox: Receiver<RoadIn>,
    span: SyncSender<SpanIn>,
    hardware: SyncSender<RoadHardwareIn>,
    context: &RunContext,
) {
    let mut machine = RoadController::new(timing);
    let mut deadline: Option<Instant> = None; // the road controller's timer (D15)
    while !context.stopped() {
        let input = match next(&inbox, &mut deadline) {
            Next::Message(input) => input,
            Next::Timeout => RoadIn::Timeout,
            Next::Idle => continue,
            Next::Closed => return,
        };
        context.log(Entry::RoadIn(input));
        for out in machine.on_input(input) {
            context.log(Entry::RoadOut(out));
            match out {
                RoadOut::Light(light) => send(&hardware, RoadHardwareIn::Light(light), context),
                RoadOut::Barriers(barriers) => send(&hardware, RoadHardwareIn::Barriers(barriers), context),
                RoadOut::Alarm => send(&hardware, RoadHardwareIn::Alarm, context),
                RoadOut::Release => send(&span, SpanIn::Release(Side::Road), context),
                RoadOut::StartTimer(ms) => deadline = deadline_in(ms),
                RoadOut::StopTimer => deadline = None,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TIMING: Timing = Timing::SPEC;

    fn road_at(state: State) -> RoadController {
        let mut road = RoadController::new(TIMING);
        road.state = state;
        road
    }

    // Verifies: T1, T2
    #[test]
    fn a_car_crossing_at_rest_is_noted() {
        let mut road = RoadController::new(TIMING);
        assert_eq!(road.on_input(RoadIn::SpanOccupied), vec![]);
        assert!(!road.clear);
        assert_eq!(road.on_input(RoadIn::SpanClear), vec![]);
        assert!(road.clear);
        assert_eq!(road.state(), State::Open);
    }

    /// T1 and T2 keep `clear` in every state M1 draws them in, with no output.
    // Verifies: T1, T2
    #[test]
    fn the_span_sensor_is_noted_in_every_state() {
        for state in [State::Open, State::Closing, State::Closed, State::Reopening, State::MinOpen] {
            let mut road = road_at(state);
            assert_eq!(road.on_input(RoadIn::SpanOccupied), vec![], "{state:?}");
            assert!(!road.clear, "{state:?}");
            assert_eq!(road.on_input(RoadIn::SpanClear), vec![], "{state:?}");
            assert!(road.clear, "{state:?}");
            assert_eq!(road.state(), state);
        }
    }

    /// A1: a car still on the span when the barrier is down keeps the span
    /// from going back until it has left.
    // Verifies: T5, A1, D11
    #[test]
    fn barriers_down_with_a_car_on_the_span_wait_for_it() {
        let mut road = road_at(State::Closing);
        road.clear = false;
        assert_eq!(road.on_input(RoadIn::BarriersDown), vec![RoadOut::StopTimer], "no Release yet");
        assert!(!road.clear);
        assert_eq!(road.state(), State::WaitingClear);
    }

    // Verifies: T6, A1, D11
    #[test]
    fn the_last_car_leaving_gives_the_span_back() {
        let mut road = road_at(State::WaitingClear);
        road.clear = false;
        assert_eq!(road.on_input(RoadIn::SpanClear), vec![RoadOut::Release]);
        assert!(road.clear);
        assert_eq!(road.state(), State::Closed);
    }

    /// In `WaitingClear`, `SpanClear` takes T6, and everything else is
    /// ignored, `SpanOccupied` included (SPEC.md, section 3.3).
    // Verifies: D14
    #[test]
    fn waiting_clear_ignores_the_rest() {
        for input in [RoadIn::SpanOccupied, RoadIn::Revoke, RoadIn::Granted, RoadIn::BarriersDown, RoadIn::BarriersUp, RoadIn::Timeout] {
            let mut road = road_at(State::WaitingClear);
            road.clear = false;
            assert_eq!(road.on_input(input), vec![], "{input:?}");
            assert!(!road.clear, "{input:?}");
            assert_eq!(road.state(), State::WaitingClear, "{input:?}");
        }
    }

    // Verifies: T3
    #[test]
    fn revoke_closes_the_road() {
        let mut road = RoadController::new(TIMING);
        assert_eq!(
            road.on_input(RoadIn::Revoke),
            vec![RoadOut::Light(Light::Red), RoadOut::Barriers(Barriers::Down), RoadOut::StartTimer(TIMING.barrier_time)]
        );
        assert_eq!(road.state(), State::Closing);
    }

    // Verifies: T4
    #[test]
    fn barriers_down_with_the_span_clear_give_the_span_back() {
        let mut road = road_at(State::Closing);
        assert_eq!(road.on_input(RoadIn::BarriersDown), vec![RoadOut::StopTimer, RoadOut::Release]);
        assert_eq!(road.state(), State::Closed);
    }

    // Verifies: T7
    #[test]
    fn granted_raises_the_barriers() {
        let mut road = road_at(State::Closed);
        assert_eq!(road.on_input(RoadIn::Granted), vec![RoadOut::Barriers(Barriers::Up), RoadOut::StartTimer(TIMING.barrier_time)]);
        assert_eq!(road.state(), State::Reopening);
    }

    // Verifies: T8
    #[test]
    fn barriers_up_reopen_the_road_for_its_minimum_open_time() {
        let mut road = road_at(State::Reopening);
        assert_eq!(
            road.on_input(RoadIn::BarriersUp),
            vec![RoadOut::StopTimer, RoadOut::Light(Light::Green), RoadOut::StartTimer(TIMING.road_min_open)]
        );
        assert_eq!(road.state(), State::MinOpen);
    }

    // Verifies: T33
    #[test]
    fn the_minimum_open_time_ends_with_no_revoke_kept() {
        let mut road = road_at(State::MinOpen);
        assert_eq!(road.on_input(RoadIn::Timeout), vec![]);
        assert_eq!(road.state(), State::Open);
    }

    /// A `Revoke` before the road has been open its minimum time is kept.
    // Verifies: T31, P9, D18
    #[test]
    fn a_revoke_before_the_minimum_open_time_is_kept() {
        for state in [State::Closed, State::Reopening, State::MinOpen] {
            let mut road = road_at(state);
            assert_eq!(road.on_input(RoadIn::Revoke), vec![], "{state:?}");
            assert!(road.revoked, "{state:?}");
            assert_eq!(road.state(), state);
        }
    }

    /// A `Revoke` in `Closing` or `WaitingClear` cannot come (the span
    /// controller sends it only on a `Request`): it is ignored, not kept.
    // Verifies: T31, D14
    #[test]
    fn a_revoke_while_closing_is_ignored() {
        for state in [State::Closing, State::WaitingClear] {
            let mut road = road_at(state);
            assert_eq!(road.on_input(RoadIn::Revoke), vec![], "{state:?}");
            assert!(!road.revoked, "{state:?}");
            assert_eq!(road.state(), state);
        }
    }

    /// The minimum open time ends with a `Revoke` kept: the road closes at
    /// once, with T3's actions.
    // Verifies: T32, P9, D18
    #[test]
    fn the_minimum_open_time_ends_with_a_revoke_kept() {
        let mut road = road_at(State::MinOpen);
        road.revoked = true;
        assert_eq!(
            road.on_input(RoadIn::Timeout),
            vec![RoadOut::Light(Light::Red), RoadOut::Barriers(Barriers::Down), RoadOut::StartTimer(TIMING.barrier_time)]
        );
        assert!(!road.revoked);
        assert_eq!(road.state(), State::Closing);
    }

    /// A whole kept round: `Revoke` in `Closed` (T31), the road reopens
    /// (T7, T8), and closes once its minimum open time is over (T32).
    // Verifies: T31, T7, T8, T32, P9
    #[test]
    fn a_revoke_kept_in_closed_closes_the_road_after_its_minimum_open_time() {
        let mut road = road_at(State::Closed);
        assert_eq!(road.on_input(RoadIn::Revoke), vec![]);
        road.on_input(RoadIn::Granted);
        road.on_input(RoadIn::BarriersUp);
        assert_eq!(road.state(), State::MinOpen);
        assert!(road.on_input(RoadIn::Timeout).contains(&RoadOut::Light(Light::Red)));
        assert_eq!(road.state(), State::Closing);
    }

    /// E2: the barrier did not confirm in time, going down (T26) or up (T27).
    // Verifies: T26, T27, E2, D6
    #[test]
    fn a_barrier_movement_not_confirmed_in_time_is_a_fault() {
        for state in [State::Closing, State::Reopening] {
            let mut road = road_at(state);
            assert_eq!(road.on_input(RoadIn::Timeout), vec![RoadOut::Alarm], "{state:?}: the timer has just run out, no StopTimer");
            assert_eq!(road.state(), State::Fault, "{state:?}");
        }
    }

    /// In `Fault` the road keeps the span, sends nothing more, and ignores
    /// every message until restart: a late confirmation, a car, a `Revoke`.
    // Verifies: P12, D6, D14
    #[test]
    fn fault_ignores_everything() {
        for input in [
            RoadIn::SpanOccupied,
            RoadIn::SpanClear,
            RoadIn::BarriersDown,
            RoadIn::BarriersUp,
            RoadIn::Revoke,
            RoadIn::Granted,
            RoadIn::Timeout,
        ] {
            let mut road = road_at(State::Fault);
            road.clear = false; // so that a `SpanClear` taken by T2 would show
            road.revoked = true; // a `Revoke` kept before the fault (T31 in `Reopening`, then T27) stays unanswered
            assert_eq!(road.on_input(input), vec![], "{input:?}");
            assert_eq!(road.state(), State::Fault, "{input:?}");
            assert!(!road.clear && road.revoked, "{input:?}: no variable changes in Fault");
        }
    }

    /// Messages with no transition in the current state are ignored (D14).
    // Verifies: D14
    #[test]
    fn other_messages_are_ignored() {
        for (state, input) in [
            (State::Open, RoadIn::Granted),
            (State::Open, RoadIn::BarriersDown),
            (State::Closing, RoadIn::Revoke),
            (State::Closed, RoadIn::BarriersUp),
            (State::Reopening, RoadIn::Granted),
            (State::MinOpen, RoadIn::BarriersDown),
        ] {
            let mut road = road_at(state);
            assert_eq!(road.on_input(input), vec![], "{input:?} in {state:?}");
            assert_eq!(road.state(), state, "{input:?} in {state:?}");
        }
    }
}
