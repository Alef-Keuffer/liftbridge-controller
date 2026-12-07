//! The river controller, as an active object: its own thread, its own inbox
//! and its own timer. The decisions are in `RiverController::on_input`, which
//! does no I/O, so it can be reviewed against its state machine, M2 (SPEC.md,
//! section 3.3); `run` receives messages, asks it what to do, and does it.

use std::sync::mpsc::{Receiver, SyncSender};
use std::time::Instant;

use crate::messages::{Entry, RiverHardwareIn, RiverIn, RiverOut, Side, SpanIn};
use crate::run_context::{deadline_in, next, send, Next, RunContext};
use crate::timing::Timing;

/// The river controller's decisions: M2.
#[derive(Clone, Debug)]
pub struct RiverController {
    #[expect(dead_code, reason = "read by M2's transitions, from issue #26")]
    timing: Timing,
}

impl RiverController {
    pub fn new(timing: Timing) -> Self {
        RiverController { timing }
    }

    /// Decides nothing yet: M2's transitions come with issue #26. Every
    /// message is ignored (D14).
    pub fn on_input(&mut self, _input: RiverIn) -> Vec<RiverOut> {
        vec![]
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
