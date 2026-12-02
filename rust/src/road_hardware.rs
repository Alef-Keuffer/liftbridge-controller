//! Fake hardware of the road side, on its own thread: the road light, the
//! barriers with their confirmation, and the span's car sensor. It is part of
//! the system, in place of the devices' software: it stands for that software
//! and for the devices (D4). On a real bridge, the software of the real
//! devices would replace this module, behind the same queues.

use std::sync::mpsc::{Receiver, RecvTimeoutError, SyncSender};

use crate::messages::{Barriers, RoadHardwareIn, RoadIn, Seen};
use crate::run_context::{send, RunContext, POLL};
use crate::Millis;

/// How long the barriers usually take to go down or up (TEST.md, section 3.4).
/// A scenario may make them slower, but not slower than `BARRIER_TIME` (AS5).
pub const BARRIER_TRAVEL: Millis = 4_000;

/// The road hardware's thread. It receives the road controller's commands and
/// the cars' movements; it sends the barriers' confirmations and the car
/// sensor's events to the road controller, and shows the road light to the
/// cars. The sensor counts the cars on the span: `SpanOccupied` when the
/// first one drives onto it, `SpanClear` when the last one drives off it.
pub fn run(
    barrier_travel: Millis,
    inbox: Receiver<RoadHardwareIn>,
    controller: SyncSender<RoadIn>,
    cars: SyncSender<Seen>,
    context: &RunContext,
) {
    let mut due: Vec<(Millis, RoadIn)> = vec![]; // confirmations still to send, and when
    let mut on_span = 0_usize; // cars on the span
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
        match input {
            RoadHardwareIn::Light(light) => send(&cars, Seen::RoadLight(light), context),
            RoadHardwareIn::Barriers(barriers) => {
                let confirmation = match barriers {
                    Barriers::Down => RoadIn::BarriersDown,
                    Barriers::Up => RoadIn::BarriersUp,
                };
                due.push((context.now() + barrier_travel, confirmation));
            }
            RoadHardwareIn::Enter => {
                on_span += 1;
                if on_span == 1 {
                    send(&controller, RoadIn::SpanOccupied, context);
                }
            }
            RoadHardwareIn::Leave if on_span > 0 => {
                on_span -= 1;
                if on_span == 0 {
                    send(&controller, RoadIn::SpanClear, context);
                }
            }
            RoadHardwareIn::Leave => {} // no car on the span: the test driver never sends this
        }
    }
}
