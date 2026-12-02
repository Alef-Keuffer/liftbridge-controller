//! Fake hardware of the river side, on its own thread: the boat signal, the
//! approach sensor and the channel sensor. It is part of the system, where a
//! driver would be: it stands for the driver and for the devices (D4). On a
//! real bridge, drivers for the real hardware would replace this module,
//! behind the same channels.

use std::sync::mpsc::{Receiver, RecvTimeoutError, SyncSender};

use crate::messages::{RiverHardwareIn, RiverIn, Seen};
use crate::run_context::{send, RunContext, POLL};

/// The river hardware's thread. It receives the river controller's commands
/// and the boats' movements; it sends the sensors' events to the river
/// controller, and shows the boat signal to the boats. Each sensor counts
/// the boats it watches, as the span's car sensor counts cars (D17): the
/// approach sensor says `ApproachOccupied` when the first boat arrives and
/// `ApproachClear` when the last one leaves; the channel sensor says
/// `ChannelOccupied` when a boat enters the channel and `ChannelClear` when
/// the last one leaves it. One thread with one inbox, so a boat that leaves
/// the approach and then enters the channel gives `ApproachClear` before
/// `ChannelOccupied`.
pub fn run(inbox: Receiver<RiverHardwareIn>, controller: SyncSender<RiverIn>, boats: SyncSender<Seen>, context: &RunContext) {
    let mut at_approach = 0_usize; // boats at the approach
    let mut in_channel = 0_usize; // boats in the channel
    while !context.stopped() {
        let input = match inbox.recv_timeout(POLL) {
            Ok(input) => input,
            Err(RecvTimeoutError::Timeout) => continue,
            Err(RecvTimeoutError::Disconnected) => return,
        };
        match input {
            RiverHardwareIn::Signal(light) => send(&boats, Seen::BoatSignal(light)),
            RiverHardwareIn::Arrive => {
                at_approach += 1;
                if at_approach == 1 {
                    send(&controller, RiverIn::ApproachOccupied);
                }
            }
            RiverHardwareIn::Depart if at_approach > 0 => {
                at_approach -= 1;
                if at_approach == 0 {
                    send(&controller, RiverIn::ApproachClear);
                }
            }
            RiverHardwareIn::Enter => {
                in_channel += 1;
                if in_channel == 1 {
                    send(&controller, RiverIn::ChannelOccupied);
                }
            }
            RiverHardwareIn::Leave if in_channel > 0 => {
                in_channel -= 1;
                if in_channel == 0 {
                    send(&controller, RiverIn::ChannelClear);
                }
            }
            // No boat there: the test driver never sends these.
            RiverHardwareIn::Depart | RiverHardwareIn::Leave => {}
        }
    }
}
