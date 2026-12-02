//! The system: the road controller, the river controller and the span
//! controller, and the fake hardware of the road, the river and the span,
//! the six active objects of SPEC.md, section 3.1. `Bridge::start` creates
//! their inboxes, gives each object the channels it needs, and starts their
//! threads: it is the communication diagram (Figure 2) in code. It knows
//! nothing of the scenario.
//!
//! The bridge's boundary is what a car or a boat does and sees (SPEC.md,
//! section 2.3): cars drive onto and off the span, boats arrive at the
//! approach, pass the boat signal, enter and leave the channel, all at the
//! fake hardware; and they see the road light and the boat signal. On a real
//! bridge, drivers for the real hardware would replace the three hardware
//! modules, behind the same channels, and the rest of this file would not
//! change.

use std::sync::mpsc::{sync_channel, Receiver, SyncSender};
use std::sync::Arc;
use std::thread::JoinHandle;

use crate::messages::{RiverHardwareIn, RoadHardwareIn, Seen};
use crate::run_context::{join, spawn, RunContext, QUEUE};
use crate::timing::Timing;
use crate::{river_controller, river_hardware, road_controller, road_hardware, span_controller, span_hardware};
use crate::Millis;

/// The fake hardware's settings (TEST.md, section 3.4).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Config {
    pub barrier_travel: Millis, // how long the barriers take to go down or up
    pub span_travel: Millis,    // how long the span takes to rise or lower
}

impl Config {
    /// The usual travel times: `BARRIER_TRAVEL` and `SPAN_TRAVEL`.
    pub const DEFAULT: Config =
        Config { barrier_travel: road_hardware::BARRIER_TRAVEL, span_travel: span_hardware::SPAN_TRAVEL };
}

/// A running bridge.
pub struct Bridge {
    /// Its inputs from the cars, at the road hardware: `Enter` and `Leave`.
    pub road: SyncSender<RoadHardwareIn>,
    /// Its inputs from the boats, at the river hardware: `Arrive`, `Depart`,
    /// `Enter` and `Leave`.
    pub river: SyncSender<RiverHardwareIn>,
    /// Its outputs to the cars and boats: the road light and the boat signal.
    pub seen: Receiver<Seen>,
    threads: Vec<JoinHandle<()>>,
    context: Arc<RunContext>,
}

impl Bridge {
    /// Starts the three controllers and the three hardware objects, each on
    /// its own thread, at rest (AS3). `timing` is the controllers' times,
    /// usually `Timing::SPEC`; `config` is the fake hardware's. The
    /// controllers log every message to `context`.
    pub fn start(timing: Timing, config: Config, context: &Arc<RunContext>) -> Bridge {
        // One inbox per active object (C1).
        let (road_tx, road_rx) = sync_channel(QUEUE); // to the road controller
        let (river_tx, river_rx) = sync_channel(QUEUE); // to the river controller
        let (span_tx, span_rx) = sync_channel(QUEUE); // to the span controller
        let (hw_road_tx, hw_road_rx) = sync_channel(QUEUE); // to the road hardware
        let (hw_river_tx, hw_river_rx) = sync_channel(QUEUE); // to the river hardware
        let (hw_span_tx, hw_span_rx) = sync_channel(QUEUE); // to the span hardware
        let (seen_tx, seen_rx) = sync_channel(QUEUE); // to the cars and boats

        let (road_span, river_span, hw_span_span) = (span_tx.clone(), span_tx.clone(), span_tx);
        let (span_road, hw_road_road) = (road_tx.clone(), road_tx);
        let (span_river, hw_river_river) = (river_tx.clone(), river_tx);
        let (road_hw, river_hw) = (hw_road_tx.clone(), hw_river_tx.clone());
        let (road_seen, river_seen) = (seen_tx.clone(), seen_tx);
        let Config { barrier_travel, span_travel } = config;
        let threads = vec![
            spawn(context, move |c| road_controller::run(timing, road_rx, road_span, road_hw, c)),
            spawn(context, move |c| river_controller::run(timing, river_rx, river_span, river_hw, c)),
            spawn(context, move |c| span_controller::run(span_rx, span_road, span_river, hw_span_tx, c)),
            spawn(context, move |c| road_hardware::run(barrier_travel, hw_road_rx, hw_road_road, road_seen, c)),
            spawn(context, move |c| river_hardware::run(hw_river_rx, hw_river_river, river_seen, c)),
            spawn(context, move |c| span_hardware::run(span_travel, hw_span_rx, hw_span_span, c)),
        ];
        Bridge { road: hw_road_tx, river: hw_river_tx, seen: seen_rx, threads, context: Arc::clone(context) }
    }

    /// Ends the run, and waits for the threads to finish.
    pub fn stop(self) {
        self.context.stop();
        self.threads.into_iter().for_each(join);
    }
}
