//! Fake hardware of the river side, on its own thread: the boat signal, the
//! approach sensor and the channel sensor. It is part of the system, in place
//! of the devices' software: it stands for that software and for the devices
//! (D4). On a real bridge, the software of the real devices would replace
//! this module, behind the same queues.

use std::sync::mpsc::{Receiver, RecvTimeoutError, SyncSender};

use crate::messages::{Light, RiverHardwareIn, RiverIn, RiverReply};
use crate::run_context::{send, RunContext, POLL};

/// The river hardware's thread (SPEC.md, sections 3.1 and 3.4). It receives
/// the river controller's commands and the boats' `Arrive`, `TurnBack`,
/// `Pass` and `Leave`; it sends the sensors' events and the boat signal's
/// confirmation to the river controller, and replies to the boats. At rest
/// the boat signal is red and no boat is at the approach or in the channel
/// (AS3). Each sensor counts the boats it watches (D17):
///
/// - `Arrive`: `ApproachOccupied` when it is the first at the approach.
/// - `TurnBack`, whatever the boat signal: `ApproachClear` when it was the last.
/// - `Pass` is checked against the boat signal (AS2): green, the boat leaves
///   the approach and enters the channel in one step (`ApproachClear` if it
///   was the last at the approach, then `ChannelOccupied` if it is the first
///   in the channel) and the reply is `Passed`; red, nothing changes and the
///   reply is `Stopped`.
/// - `Leave`: `ChannelClear` when it was the last in the channel.
/// - `Signal(Red)`: the signal turns red, and `SignalRed` confirms it
///   (ADR-0011). There is no `Alarm` on the river.
///
/// One thread with one queue to the river controller, so a boat that passed
/// the signal while it was green is reported before the `SignalRed` (AS11).
// Implements: C2, D4, D17, AS2, AS11
pub fn run(inbox: Receiver<RiverHardwareIn>, controller: SyncSender<RiverIn>, boats: SyncSender<RiverReply>, context: &RunContext) {
    let mut signal = Light::Red;
    let mut at_approach = 0_usize; // boats at the approach
    let mut in_channel = 0_usize; // boats in the channel
    while !context.stopped() {
        let input = match inbox.recv_timeout(POLL) {
            Ok(input) => input,
            Err(RecvTimeoutError::Timeout) => continue,
            Err(RecvTimeoutError::Disconnected) => return,
        };
        match input {
            RiverHardwareIn::Signal(Light::Green) => {
                signal = Light::Green;
                send(&boats, RiverReply::Green, context);
            }
            RiverHardwareIn::Signal(Light::Red) => {
                signal = Light::Red;
                send(&boats, RiverReply::Red, context);
                send(&controller, RiverIn::SignalRed, context);
            }
            RiverHardwareIn::Arrive => {
                at_approach += 1;
                if at_approach == 1 {
                    send(&controller, RiverIn::ApproachOccupied, context);
                }
            }
            RiverHardwareIn::TurnBack if at_approach > 0 => {
                at_approach -= 1;
                if at_approach == 0 {
                    send(&controller, RiverIn::ApproachClear, context);
                }
            }
            RiverHardwareIn::Pass if signal == Light::Green => {
                if at_approach > 0 {
                    at_approach -= 1;
                    if at_approach == 0 {
                        send(&controller, RiverIn::ApproachClear, context);
                    }
                }
                in_channel += 1;
                if in_channel == 1 {
                    send(&controller, RiverIn::ChannelOccupied, context);
                }
                send(&boats, RiverReply::Passed, context);
            }
            RiverHardwareIn::Pass => send(&boats, RiverReply::Stopped, context),
            RiverHardwareIn::Leave if in_channel > 0 => {
                in_channel -= 1;
                if in_channel == 0 {
                    send(&controller, RiverIn::ChannelClear, context);
                }
            }
            // No boat there: the test driver never sends these.
            RiverHardwareIn::TurnBack | RiverHardwareIn::Leave => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::run_context::{join, spawn, QUEUE};
    use std::sync::mpsc::{sync_channel, Receiver};
    use std::sync::Arc;
    use std::thread::JoinHandle;
    use std::time::Duration;

    const WAIT: Duration = Duration::from_millis(500);

    struct Running {
        context: Arc<RunContext>,
        to_hardware: SyncSender<RiverHardwareIn>,
        controller: Receiver<RiverIn>,
        boats: Receiver<RiverReply>,
        thread: JoinHandle<()>,
    }

    fn start() -> Running {
        let context = Arc::new(RunContext::new());
        let (to_hardware, inbox) = sync_channel(QUEUE);
        let (to_controller, controller) = sync_channel(QUEUE);
        let (to_boats, boats) = sync_channel(QUEUE);
        let thread = spawn(&context, move |c| run(inbox, to_controller, to_boats, c));
        Running { context, to_hardware, controller, boats, thread }
    }

    fn give(running: &Running, input: RiverHardwareIn) {
        running.to_hardware.send(input).expect("the hardware is running");
    }

    fn stop(running: Running) {
        running.context.stop();
        join(running.thread);
    }

    /// TEST.md, criterion 1, the river hardware's channel count: two `Pass`
    /// while green, then two `Leave`: `ChannelOccupied` once, on the first
    /// `Pass`; nothing on the first `Leave`; `ChannelClear` on the second.
    // Verifies: D17
    #[test]
    fn the_channel_sensor_counts_boats() {
        let running = start();
        give(&running, RiverHardwareIn::Arrive);
        give(&running, RiverHardwareIn::Arrive);
        give(&running, RiverHardwareIn::Signal(Light::Green));
        give(&running, RiverHardwareIn::Pass);
        give(&running, RiverHardwareIn::Pass);
        assert_eq!(running.boats.recv_timeout(WAIT), Ok(RiverReply::Green));
        assert_eq!(running.boats.recv_timeout(WAIT), Ok(RiverReply::Passed));
        assert_eq!(running.boats.recv_timeout(WAIT), Ok(RiverReply::Passed));
        let seen: Vec<RiverIn> = running.controller.try_iter().collect();
        assert_eq!(seen, vec![RiverIn::ApproachOccupied, RiverIn::ChannelOccupied, RiverIn::ApproachClear]);

        give(&running, RiverHardwareIn::Leave);
        give(&running, RiverHardwareIn::Signal(Light::Red)); // a marker: it is handled after the first Leave
        assert_eq!(running.controller.recv_timeout(WAIT), Ok(RiverIn::SignalRed), "nothing on the first Leave");
        give(&running, RiverHardwareIn::Leave);
        assert_eq!(running.controller.recv_timeout(WAIT), Ok(RiverIn::ChannelClear));
        stop(running);
    }

    /// TEST.md, criterion 1, the river hardware's boat-signal check: after
    /// `Signal(Red)`, `Pass` gets `Stopped`, with no `ApproachClear` and no
    /// `ChannelOccupied`, both counts unchanged.
    // Verifies: AS2
    #[test]
    fn pass_is_checked_against_the_boat_signal() {
        let running = start();
        give(&running, RiverHardwareIn::Arrive);
        give(&running, RiverHardwareIn::Signal(Light::Red));
        give(&running, RiverHardwareIn::Pass);
        assert_eq!(running.boats.recv_timeout(WAIT), Ok(RiverReply::Red));
        assert_eq!(running.boats.recv_timeout(WAIT), Ok(RiverReply::Stopped));
        let seen: Vec<RiverIn> = running.controller.try_iter().collect();
        assert_eq!(seen, vec![RiverIn::ApproachOccupied, RiverIn::SignalRed], "no ApproachClear, no ChannelOccupied");

        // The counts are unchanged: the boat is still the only one at the approach.
        give(&running, RiverHardwareIn::TurnBack);
        assert_eq!(running.controller.recv_timeout(WAIT), Ok(RiverIn::ApproachClear));
        give(&running, RiverHardwareIn::Leave); // no boat in the channel: nothing
        give(&running, RiverHardwareIn::Signal(Light::Red));
        assert_eq!(running.controller.recv_timeout(WAIT), Ok(RiverIn::SignalRed), "no ChannelClear: the channel was clear");
        stop(running);
    }
}
