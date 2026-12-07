//! Fake hardware of the span, on its own thread: the span motor and the
//! span's position sensors. It is part of the system, in place of the span's
//! software: it stands for that software and for the span (D4). On a real
//! bridge, the software of the real span would replace this module, behind
//! the same queues.

use std::sync::mpsc::{Receiver, RecvTimeoutError, SyncSender};
use std::time::{Duration, Instant};

use crate::messages::{Motion, SpanHardwareIn, SpanIn};
use crate::run_context::{send, RunContext, POLL};
use crate::Millis;

/// How long the span usually takes to rise or lower (TEST.md, section 3.4).
pub const SPAN_TRAVEL: Millis = 15_000;

/// The span hardware's thread (SPEC.md, sections 3.1 and 3.4). It receives the
/// span controller's commands, and confirms each movement `span_travel`
/// later (`Raised` or `Down`), as a due time while the inbox is still read;
/// the `stuck`-th movement is never confirmed. `Alarm` is warning-only: it
/// cancels no movement, and a late confirmation is still sent (S19).
// Implements: C2, D4
pub fn run(
    span_travel: Millis,
    stuck: Option<usize>,
    inbox: Receiver<SpanHardwareIn>,
    controller: SyncSender<SpanIn>,
    context: &RunContext,
) {
    let mut due: Vec<(Instant, SpanIn)> = vec![]; // confirmations still to send, and when
    let mut moves = 0_usize; // span movements commanded so far
    while !context.stopped() {
        // Send what is due.
        let now = Instant::now();
        let (ready, moving): (Vec<_>, Vec<_>) = due.into_iter().partition(|&(t, _)| t <= now);
        due = moving;
        for (_, event) in ready {
            send(&controller, event, context);
        }
        let input = match inbox.recv_timeout(POLL) {
            Ok(input) => input,
            Err(RecvTimeoutError::Timeout) => continue,
            Err(RecvTimeoutError::Disconnected) => return,
        };
        match input {
            SpanHardwareIn::Motor(motion) => {
                moves += 1;
                if stuck != Some(moves) {
                    let confirmation = match motion {
                        Motion::Raise => SpanIn::Raised,
                        Motion::Lower => SpanIn::Down,
                    };
                    due.push((Instant::now() + Duration::from_millis(span_travel), confirmation));
                }
            }
            SpanHardwareIn::Alarm => {} // warning-only (SPEC.md, section 3.1)
        }
    }
}
