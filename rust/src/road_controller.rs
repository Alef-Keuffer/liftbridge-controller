//! The road controller, as an active object: its own thread, its own inbox
//! and its own timer. The decisions are in `RoadController::on_input`, which
//! does no I/O, so it can be reviewed against its state machine, M1 (SPEC.md,
//! section 3.3); `run` receives messages, asks it what to do, and does it.

use std::sync::mpsc::{Receiver, SyncSender};
use std::time::Instant;

use crate::messages::{Entry, RoadHardwareIn, RoadIn, RoadOut, Side, SpanIn};
use crate::run_context::{deadline_in, next, send, Next, RunContext};
use crate::timing::Timing;

/// The road controller's decisions: M1.
#[derive(Clone, Debug)]
pub struct RoadController {
    #[expect(dead_code, reason = "read by M1's transitions, from issue #26")]
    timing: Timing,
}

impl RoadController {
    pub fn new(timing: Timing) -> Self {
        RoadController { timing }
    }

    /// Decides nothing yet: M1's transitions come with issue #26. Every
    /// message is ignored (D14).
    pub fn on_input(&mut self, _input: RoadIn) -> Vec<RoadOut> {
        vec![]
    }
}

/// The road controller's thread. It is given its inbox, and the queues to
/// the span controller and to the road hardware, when it starts. It logs
/// every message it receives and sends, and keeps running until the stop
/// flag, in `Fault` too (C1, D14).
// Implements: C1, D5, D8, D14, D15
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
