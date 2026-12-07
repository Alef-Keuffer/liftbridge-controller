//! Fake hardware of the road side, on its own thread: the road light, the
//! barrier with its confirmation, and the span's car sensor. It is part of
//! the system, in place of the devices' software: it stands for that software
//! and for the devices (D4). On a real bridge, the software of the real
//! devices would replace this module, behind the same queues.

use std::sync::mpsc::{Receiver, RecvTimeoutError, SyncSender};
use std::time::{Duration, Instant};

use crate::messages::{Barriers, Light, RoadHardwareIn, RoadIn, RoadReply};
use crate::run_context::{send, RunContext, POLL};
use crate::Millis;

/// How long the barrier usually takes to go down or up (TEST.md, section 3.4).
pub const BARRIER_TRAVEL: Millis = 4_000;

/// The road hardware's thread (SPEC.md, sections 3.1 and 3.4). It receives the
/// road controller's commands and the cars' `Enter` and `Leave`; it sends the
/// barrier's confirmations and the car sensor's events to the road controller,
/// and replies to the cars. At rest the road light is green, the barrier up,
/// and no car is on the span (AS3).
///
/// - `Enter` is checked against the road light (AS1): green, the car is on the
///   span (`SpanOccupied` if it is the first) and the reply is `Entered`; red,
///   nothing changes and the reply is `Stopped`.
/// - `Leave`: the car drives off the far end, even with the barrier down
///   (C8); `SpanClear` when it was the last.
/// - A barrier movement is a due time, `barrier_travel` after its command,
///   while the inbox is still read; the `stuck`-th movement is never
///   confirmed (TEST.md, section 3.1).
/// - `Alarm` is warning-only: it cancels no movement, and a late confirmation
///   is still sent (S18).
///
/// One thread with one queue to the road controller, so a car seen on the
/// span before the barrier is down is reported before `BarriersDown` (AS10).
// Implements: C2, D4, AS1, AS10
pub fn run(
    barrier_travel: Millis,
    stuck: Option<usize>,
    inbox: Receiver<RoadHardwareIn>,
    controller: SyncSender<RoadIn>,
    cars: SyncSender<RoadReply>,
    context: &RunContext,
) {
    let mut due: Vec<(Instant, RoadIn)> = vec![]; // confirmations still to send, and when
    let mut light = Light::Green;
    let mut on_span = 0_usize; // cars on the span
    let mut moves = 0_usize; // barrier movements commanded so far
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
            RoadHardwareIn::Light(new) => {
                light = new;
                let reply = match new {
                    Light::Green => RoadReply::Green,
                    Light::Red => RoadReply::Red,
                };
                send(&cars, reply, context);
            }
            RoadHardwareIn::Barriers(barriers) => {
                moves += 1;
                if stuck != Some(moves) {
                    let confirmation = match barriers {
                        Barriers::Down => RoadIn::BarriersDown,
                        Barriers::Up => RoadIn::BarriersUp,
                    };
                    due.push((Instant::now() + Duration::from_millis(barrier_travel), confirmation));
                }
            }
            RoadHardwareIn::Alarm => {} // warning-only (SPEC.md, section 3.1)
            RoadHardwareIn::Enter if light == Light::Green => {
                on_span += 1;
                if on_span == 1 {
                    send(&controller, RoadIn::SpanOccupied, context);
                }
                send(&cars, RoadReply::Entered, context);
            }
            RoadHardwareIn::Enter => send(&cars, RoadReply::Stopped, context),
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::run_context::{join, spawn, QUEUE};
    use std::sync::mpsc::sync_channel;
    use std::sync::Arc;
    use std::time::Duration;

    const WAIT: Duration = Duration::from_millis(500); // ample for one message on an idle thread
    const QUIET: Duration = Duration::from_millis(50); // long enough to show that nothing more comes
    const TEST_TRAVEL: Millis = 10; // a fast barrier, so the test does not wait for BARRIER_TRAVEL

    /// TEST.md, criterion 1, the road hardware's road-light check: after
    /// `Light(Red)`, `Enter` gets `Stopped`, nothing reaches the road
    /// controller and the count is unchanged; after `Light(Green)`, `Enter`
    /// gets `Entered` and `SpanOccupied`.
    // Verifies: AS1
    #[test]
    fn enter_is_checked_against_the_road_light() {
        let context = Arc::new(RunContext::new());
        let (to_hardware, inbox) = sync_channel(QUEUE);
        let (to_controller, controller) = sync_channel(QUEUE);
        let (to_cars, cars) = sync_channel(QUEUE);
        let thread = spawn(&context, move |c| run(BARRIER_TRAVEL, None, inbox, to_controller, to_cars, c));

        to_hardware.send(RoadHardwareIn::Light(Light::Red)).expect("the hardware is running");
        to_hardware.send(RoadHardwareIn::Enter).expect("the hardware is running");
        assert_eq!(cars.recv_timeout(WAIT), Ok(RoadReply::Red));
        assert_eq!(cars.recv_timeout(WAIT), Ok(RoadReply::Stopped));
        assert!(controller.try_recv().is_err(), "nothing to the road controller");

        to_hardware.send(RoadHardwareIn::Light(Light::Green)).expect("the hardware is running");
        to_hardware.send(RoadHardwareIn::Enter).expect("the hardware is running");
        assert_eq!(cars.recv_timeout(WAIT), Ok(RoadReply::Green));
        assert_eq!(cars.recv_timeout(WAIT), Ok(RoadReply::Entered));
        assert_eq!(controller.recv_timeout(WAIT), Ok(RoadIn::SpanOccupied), "the count was 0: the stopped car was not counted");

        context.stop();
        join(thread);
    }

    /// The `stuck`-th barrier movement is never confirmed; the others are.
    #[test]
    fn the_stuck_movement_is_never_confirmed() {
        let context = Arc::new(RunContext::new());
        let (to_hardware, inbox) = sync_channel(QUEUE);
        let (to_controller, controller) = sync_channel(QUEUE);
        let (to_cars, _cars) = sync_channel(QUEUE);
        let thread = spawn(&context, move |c| run(TEST_TRAVEL, Some(1), inbox, to_controller, to_cars, c));

        to_hardware.send(RoadHardwareIn::Barriers(Barriers::Down)).expect("the hardware is running");
        to_hardware.send(RoadHardwareIn::Alarm).expect("the hardware is running");
        to_hardware.send(RoadHardwareIn::Barriers(Barriers::Up)).expect("the hardware is running");
        assert_eq!(controller.recv_timeout(WAIT), Ok(RoadIn::BarriersUp), "the 1st movement, down, is stuck");
        assert!(controller.recv_timeout(QUIET).is_err());

        context.stop();
        join(thread);
    }
}
