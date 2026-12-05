//! The span controller, as an active object: its own thread and its own
//! inbox. It owns the span: it alone moves it, and it decides whether the
//! road or the river holds it (D2, D3). The decisions are in
//! `SpanController::on_input`, which does no I/O, so it can be reviewed
//! against its state machine, M3 (SPEC.md, section 3.3); `run` receives
//! messages, asks it what to do, and does it. It has no timer.

use std::sync::mpsc::{Receiver, SyncSender};

use crate::messages::{Entry, RiverIn, RoadIn, Side, SpanHardwareIn, SpanIn, SpanOut};
use crate::run_context::{next, send, Next, RunContext};

/// The span controller's decisions: M3.
#[derive(Clone, Debug, Default)]
pub struct SpanController {}

impl SpanController {
    pub fn new() -> Self {
        SpanController {}
    }

    /// Decides nothing yet: M3's transitions come with issue #26. Every
    /// message is ignored (D14).
    pub fn on_input(&mut self, _input: SpanIn) -> Vec<SpanOut> {
        vec![]
    }
}

/// The span controller's thread. It is given its inbox, and the queues to
/// the road controller, the river controller and the span hardware, when it
/// starts.
pub fn run(
    inbox: Receiver<SpanIn>,
    road: SyncSender<RoadIn>,
    river: SyncSender<RiverIn>,
    hardware: SyncSender<SpanHardwareIn>,
    context: &RunContext,
) {
    let mut machine = SpanController::new();
    let mut no_timer = None; // the span controller keeps no timer
    while !context.stopped() {
        let input = match next(&inbox, &mut no_timer) {
            Next::Message(input) => input,
            Next::Timeout | Next::Idle => continue,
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
            }
        }
    }
}
