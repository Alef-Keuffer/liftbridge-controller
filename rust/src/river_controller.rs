//! The river controller, as an active object: its own thread, its own inbox
//! and its own timer. The decisions are in `RiverController::on_input`, which
//! does no I/O, so it can be reviewed against its state machine, M2 (SPEC.md,
//! section 3.3); `run` receives messages, asks it what to do, and does it.

use std::sync::mpsc::{Receiver, SyncSender};
use std::time::Instant;

use crate::messages::{Entry, Light, RiverHardwareIn, RiverIn, RiverOut, Side, SpanIn};
use crate::run_context::{deadline_in, next, send, Next, RunContext};
use crate::timing::Timing;

/// The river controller's states (M2, SPEC.md, section 3.3).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum State {
    Idle,       // the boat signal red, the river not asking for the span
    Waiting,    // the river has asked for the span
    Entering,   // the boat signal green, the channel clear
    Passing,    // a boat in the channel
    Confirming, // the signal commanded red and the channel clear: waiting for `SignalRed`
}

/// The river controller's decisions: M2.
#[derive(Clone, Debug)]
pub struct RiverController {
    state: State,
    waiting: bool,   // whether a boat waits at the approach (false at the start, AS3)
    confirmed: bool, // whether `SignalRed` confirmed the last `Signal(Red)`
    timing: Timing,
}

impl RiverController {
    pub fn new(timing: Timing) -> Self {
        RiverController { state: State::Idle, waiting: false, confirmed: true, timing }
    }

    pub fn state(&self) -> State {
        self.state
    }

    /// M2: given a message, the next state and what to do, in order. The
    /// river keeps whether a boat waits at the approach, in every state (T22,
    /// T23); the boat signal turns red as soon as a boat enters the channel
    /// (D12), and
    /// the river gives the span back only once the channel is clear and
    /// `SignalRed` has confirmed the last red (P2, P13). A message with no
    /// transition in the current state is ignored (D14).
    // Implements: P2, P3, P13, D12, D16, D18, D20, E1, A2; P6 and P8 in part (the give-up race, S3, is checked with issue #30)
    pub fn on_input(&mut self, input: RiverIn) -> Vec<RiverOut> {
        use RiverIn as In;
        use State::*;
        match (self.state, input) {
            // Implements: T9
            (Idle, In::ApproachOccupied) => {
                self.waiting = true;
                self.state = State::Waiting;
                vec![RiverOut::Request]
            }
            // Implements: T22 (internal, in every state but `Idle`)
            (Waiting | Entering | Passing | Confirming, In::ApproachOccupied) => {
                self.waiting = true;
                vec![]
            }
            // Implements: T23
            (_, In::ApproachClear) => {
                self.waiting = false;
                vec![]
            }
            // Implements: T10
            (Waiting, In::Granted) => {
                self.state = Entering;
                vec![RiverOut::Signal(Light::Green), RiverOut::StartTimer(self.timing.boat_give_up)]
            }
            // Implements: T11
            (Entering, In::ChannelOccupied) => {
                self.confirmed = false;
                self.state = Passing;
                vec![RiverOut::Signal(Light::Red), RiverOut::StopTimer]
            }
            // Implements: T36
            (Passing, In::SignalRed) => {
                self.confirmed = true;
                vec![]
            }
            // Implements: T12
            (Passing, In::ChannelClear) if self.confirmed => self.give_span_back(),
            // Implements: T35
            (Passing, In::ChannelClear) if !self.confirmed => {
                self.state = Confirming;
                vec![]
            }
            // Implements: T18
            (Entering, In::Timeout) => {
                self.confirmed = false;
                self.state = Confirming;
                vec![RiverOut::Signal(Light::Red)]
            }
            // Implements: T19 (no timer runs in `Confirming`, so no `StopTimer`)
            (Confirming, In::ChannelOccupied) => {
                self.state = Passing;
                vec![]
            }
            // Implements: T20
            (Confirming, In::SignalRed) => {
                self.confirmed = true;
                self.give_span_back()
            }
            _ => vec![], // ignored (D14)
        }
    }

    /// The choice `boatWaits` of M2, after T12 or T20: the channel is clear
    /// and the red confirmed. If a boat waits, the river asks again at once,
    /// sending `Request` before the `Release` the span controller acts on
    /// (T24, D18, D20); otherwise it is idle again (T25).
    // Implements: T24, T25, D18, D20
    fn give_span_back(&mut self) -> Vec<RiverOut> {
        if self.waiting {
            self.state = State::Waiting;
            vec![RiverOut::Request, RiverOut::Release]
        } else {
            self.state = State::Idle;
            vec![RiverOut::Release]
        }
    }
}

/// The river controller's thread. It is given its inbox, and the queues to
/// the span controller and to the river hardware, when it starts. It logs
/// every message it receives and sends.
// Implements: C1, D5, D8, D14, D15
pub fn run(
    timing: Timing,
    inbox: Receiver<RiverIn>,
    span: SyncSender<SpanIn>,
    hardware: SyncSender<RiverHardwareIn>,
    context: &RunContext,
) {
    let mut machine = RiverController::new(timing);
    let mut deadline: Option<Instant> = None; // the river controller's timer (D15)
    while !context.stopped() {
        let input = match next(&inbox, &mut deadline) {
            Next::Message(input) => input,
            Next::Timeout => RiverIn::Timeout,
            Next::Idle => continue,
            Next::Closed => return,
        };
        context.log(Entry::RiverIn(input));
        for out in machine.on_input(input) {
            context.log(Entry::RiverOut(out));
            match out {
                RiverOut::Signal(light) => send(&hardware, RiverHardwareIn::Signal(light), context),
                RiverOut::Request => send(&span, SpanIn::Request, context),
                RiverOut::Release => send(&span, SpanIn::Release(Side::River), context),
                RiverOut::StartTimer(ms) => deadline = deadline_in(ms),
                RiverOut::StopTimer => deadline = None,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TIMING: Timing = Timing::SPEC;

    fn river_at(state: State) -> RiverController {
        let mut river = RiverController::new(TIMING);
        river.state = state;
        river
    }

    // Verifies: T9
    #[test]
    fn a_boat_at_the_approach_asks_for_the_span() {
        let mut river = RiverController::new(TIMING);
        assert_eq!(river.on_input(RiverIn::ApproachOccupied), vec![RiverOut::Request]);
        assert!(river.waiting);
        assert_eq!(river.state(), State::Waiting);
    }

    // Verifies: T10
    #[test]
    fn granted_turns_the_boat_signal_green() {
        let mut river = river_at(State::Waiting);
        assert_eq!(river.on_input(RiverIn::Granted), vec![RiverOut::Signal(Light::Green), RiverOut::StartTimer(TIMING.boat_give_up)]);
        assert_eq!(river.state(), State::Entering);
    }

    // Verifies: T23
    #[test]
    fn a_boat_leaving_the_approach_is_noted() {
        let mut river = river_at(State::Entering);
        river.waiting = true;
        assert_eq!(river.on_input(RiverIn::ApproachClear), vec![]);
        assert!(!river.waiting);
        assert_eq!(river.state(), State::Entering);
    }

    // Verifies: T11
    #[test]
    fn a_boat_in_the_channel_turns_the_signal_red() {
        let mut river = river_at(State::Entering);
        assert_eq!(river.on_input(RiverIn::ChannelOccupied), vec![RiverOut::Signal(Light::Red), RiverOut::StopTimer]);
        assert!(!river.confirmed);
        assert_eq!(river.state(), State::Passing);
    }

    // Verifies: T36
    #[test]
    fn signal_red_confirms_the_red() {
        let mut river = river_at(State::Passing);
        river.confirmed = false;
        assert_eq!(river.on_input(RiverIn::SignalRed), vec![]);
        assert!(river.confirmed);
        assert_eq!(river.state(), State::Passing);
    }

    // Verifies: T12, T25
    #[test]
    fn a_clear_channel_with_the_red_confirmed_gives_the_span_back() {
        let mut river = river_at(State::Passing);
        river.confirmed = true;
        river.waiting = false;
        assert_eq!(river.on_input(RiverIn::ChannelClear), vec![RiverOut::Release]);
        assert_eq!(river.state(), State::Idle);
    }

    /// TEST.md, criterion 1: T35, which no scenario can force.
    // Verifies: T35, P13
    #[test]
    fn a_clear_channel_before_the_red_is_confirmed_waits_for_it() {
        let mut river = river_at(State::Passing);
        river.confirmed = false;
        assert_eq!(river.on_input(RiverIn::ChannelClear), vec![], "no Release before SignalRed");
        assert_eq!(river.state(), State::Confirming);
        assert!(!river.confirmed, "the red is still not confirmed");
    }

    /// E1: no boat entered the channel within the give-up time.
    // Verifies: T18
    #[test]
    fn the_give_up_time_turns_the_signal_red() {
        let mut river = river_at(State::Entering);
        assert_eq!(river.on_input(RiverIn::Timeout), vec![RiverOut::Signal(Light::Red)], "no StopTimer: the timer has just run out");
        assert!(!river.confirmed);
        assert_eq!(river.state(), State::Confirming);
    }

    /// In `Confirming` the span goes back only once `SignalRed` has confirmed
    /// the red (P13).
    // Verifies: T20, T25, P13
    #[test]
    fn signal_red_in_confirming_gives_the_span_back() {
        let mut river = river_at(State::Confirming);
        river.confirmed = false;
        assert_eq!(river.on_input(RiverIn::SignalRed), vec![RiverOut::Release]);
        assert!(river.confirmed);
        assert_eq!(river.state(), State::Idle);
    }

    /// With a boat still waiting, the river asks again at once: `Request`
    /// before `Release` (D20), after T20 as after T12.
    // Verifies: T20, T12, T24, D18, D20
    #[test]
    fn a_boat_still_waiting_gets_the_next_opening() {
        for (state, input) in [(State::Confirming, RiverIn::SignalRed), (State::Passing, RiverIn::ChannelClear)] {
            let mut river = river_at(state);
            river.confirmed = state == State::Passing;
            river.waiting = true;
            assert_eq!(river.on_input(input), vec![RiverOut::Request, RiverOut::Release], "{input:?} in {state:?}");
            assert_eq!(river.state(), State::Waiting, "{input:?} in {state:?}");
        }
    }

    /// TEST.md, criterion 1: T19, which S3 takes only in rare orders. A boat
    /// that passed the signal before the red is seen in the channel before
    /// `SignalRed` (AS11): the river keeps the span until it has left.
    // Verifies: T19, P2
    #[test]
    fn a_boat_seen_in_the_channel_after_a_give_up_keeps_the_span() {
        let mut river = river_at(State::Confirming);
        river.confirmed = false;
        assert_eq!(river.on_input(RiverIn::ChannelOccupied), vec![], "no StopTimer: no timer runs in Confirming");
        assert_eq!(river.state(), State::Passing);
        assert_eq!(river.on_input(RiverIn::SignalRed), vec![], "T36: the red is confirmed, the boat is still in the channel");
        assert_eq!(river.on_input(RiverIn::ChannelClear), vec![RiverOut::Release], "T12, T25");
        assert_eq!(river.state(), State::Idle);
    }

    /// In `Confirming` the channel is clear and no timer runs: nothing but
    /// `SignalRed` (T20), `ChannelOccupied` (T19) and the approach sensor
    /// (T22, T23) has a transition.
    // Verifies: D14, D15
    #[test]
    fn confirming_ignores_the_rest() {
        for input in [RiverIn::Timeout, RiverIn::Granted, RiverIn::ChannelClear] {
            let mut river = river_at(State::Confirming);
            river.confirmed = false;
            assert_eq!(river.on_input(input), vec![], "{input:?}");
            assert_eq!(river.state(), State::Confirming, "{input:?}");
        }
    }

    /// TEST.md / review of #26: S21 cannot show T22, so it is tested here. A
    /// boat seen at the approach during an opening is noted, in every state
    /// but `Idle`, with no output and no change of state.
    // Verifies: T22, A2
    #[test]
    fn a_boat_arriving_during_an_opening_is_noted() {
        for state in [State::Waiting, State::Entering, State::Passing, State::Confirming] {
            let mut river = river_at(state);
            assert_eq!(river.on_input(RiverIn::ApproachOccupied), vec![], "{state:?}");
            assert!(river.waiting, "{state:?}");
            assert_eq!(river.state(), state);
        }
    }

    /// A2: a boat that arrived during the opening gets the next one: T22
    /// then T24 when the channel is clear and the red confirmed.
    // Verifies: T22, T24, A2, D18, D20
    #[test]
    fn a_boat_arriving_during_an_opening_gets_the_next_one() {
        let mut river = river_at(State::Passing);
        river.confirmed = true;
        assert_eq!(river.on_input(RiverIn::ApproachOccupied), vec![]);
        assert_eq!(river.on_input(RiverIn::ChannelClear), vec![RiverOut::Request, RiverOut::Release]);
        assert_eq!(river.state(), State::Waiting);
    }

    /// Messages with no transition in the current state are ignored (D14).
    // Verifies: D14
    #[test]
    fn other_messages_are_ignored() {
        for (state, input) in [
            (State::Idle, RiverIn::Granted),
            (State::Idle, RiverIn::ChannelClear),
            (State::Waiting, RiverIn::ChannelOccupied),
            (State::Entering, RiverIn::ChannelClear),
            (State::Passing, RiverIn::Granted),
        ] {
            let mut river = river_at(state);
            assert_eq!(river.on_input(input), vec![], "{input:?} in {state:?}");
            assert_eq!(river.state(), state, "{input:?} in {state:?}");
        }
    }
}
