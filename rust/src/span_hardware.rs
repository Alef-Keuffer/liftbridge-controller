//! Fake hardware of the span, on its own thread: the span motor and the
//! span's position sensors. It is part of the system, in place of the
//! span's software: it stands for that software and for the span (D4). On a
//! real bridge, the software of the real span would replace this module,
//! behind the same queues.

use std::sync::mpsc::{Receiver, RecvTimeoutError, SyncSender};

use crate::messages::{Motion, SpanHardwareIn, SpanIn};
use crate::run_context::{send, RunContext, POLL};
use crate::Millis;

/// How long the span usually takes to rise or lower (TEST.md, section 3.4).
/// A scenario may make it slower, but not slower than `SPAN_TIME` (AS5).
pub const SPAN_TRAVEL: Millis = 15_000;

/// The span hardware's thread. It receives the span controller's motor
/// commands, and confirms each `span_travel` later: `Raised` or `Down`.
pub fn run(span_travel: Millis, inbox: Receiver<SpanHardwareIn>, controller: SyncSender<SpanIn>, context: &RunContext) {
    let mut due: Vec<(Millis, SpanIn)> = vec![]; // confirmations still to send, and when
    while !context.stopped() {
        // Send what is due.
        let now = context.now();
        due.retain(|&(t, event)| {
            if t <= now {
                send(&controller, event, context);
            }
            t > now
        });
        let input = match inbox.recv_timeout(POLL) {
            Ok(input) => input,
            Err(RecvTimeoutError::Timeout) => continue,
            Err(RecvTimeoutError::Disconnected) => return,
        };
        let SpanHardwareIn::Motor(motion) = input;
        let confirmation = match motion {
            Motion::Raise => SpanIn::Raised,
            Motion::Lower => SpanIn::Down,
        };
        due.push((context.now() + span_travel, confirmation));
    }
}
