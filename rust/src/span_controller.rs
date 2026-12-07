//! The span controller, as an active object: its own thread, its own inbox
//! and its own timer. It owns the span: it alone moves it, and it decides
//! whether the road or the river holds it (D2, D3). The decisions are in
//! `SpanController::on_input`, which does no I/O, so it can be reviewed
//! against its state machine, M3 (SPEC.md, section 3.3); `run` receives
//! messages, asks it what to do, and does it.

use std::sync::mpsc::{Receiver, SyncSender};
use std::time::Instant;

use crate::messages::{Entry, RiverIn, RoadIn, Side, SpanHardwareIn, SpanIn, SpanOut};
use crate::run_context::{deadline_in, next, send, Next, RunContext};
use crate::timing::Timing;

/// The span controller's decisions: M3.
#[derive(Clone, Debug)]
pub struct SpanController {
    #[expect(dead_code, reason = "read by M3's transitions, from issue #26")]
    timing: Timing,
}

impl SpanController {
    pub fn new(timing: Timing) -> Self {
        SpanController { timing }
    }

    /// Decides nothing yet: M3's transitions come with issue #26. Every
    /// message is ignored (D14).
    pub fn on_input(&mut self, _input: SpanIn) -> Vec<SpanOut> {
        vec![]
    }
}

/// The span controller's thread. It is given its inbox, and the queues to
/// the road controller, the river controller and the span hardware, when it
/// starts. It logs every message it receives and sends, and keeps running
/// until the stop flag, in `Fault` too (C1, D14).
// Implements: C1, D5, D8, D14, D15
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
