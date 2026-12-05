//! The system: the road controller, the river controller and the span
//! controller, and the fake hardware of the road, the river and the span,
//! the six active objects of SPEC.md, section 3.1. `Bridge::start` creates
//! their inboxes, gives each object the queues it sends to, and starts their
//! threads: it is the communication diagram (Figure 2) in code. It knows
//! nothing of the scenario.
//!
//! The bridge's boundary is what a car or a boat does and sees (SPEC.md,
//! section 2.3): cars drive onto and off the span, boats arrive at the
//! approach, pass the boat signal, enter and leave the channel, all at the
//! fake hardware; and they see the road light and the boat signal. On a real
//! bridge, the software of the real devices would replace the three hardware
//! modules, behind the same queues, and the rest of this file would not
//! change.

use std::sync::mpsc::{sync_channel, Receiver, SyncSender};
use std::sync::Arc;
use std::thread::JoinHandle;

use crate::messages::{RiverHardwareIn, RoadHardwareIn, Seen};
use crate::run_context::{join, spawn, RunContext, QUEUE};
use crate::timing::Timing;
use crate::{river_controller, river_hardware, road_controller, road_hardware, span_controller, span_hardware};
use crate::Millis;

/// The fake hardware's settings (TEST.md, section 3.4). The usual values are
/// `road_hardware::BARRIER_TRAVEL` and `span_hardware::SPAN_TRAVEL`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Config {
    pub barrier_travel: Millis, // how long the barriers take to go down or up
    pub span_travel: Millis,    // how long the span takes to rise or lower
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
    // Implements: C1, C2, D1, D4, D9
    pub fn start(timing: Timing, config: Config, context: &Arc<RunContext>) -> Bridge {
        // One bounded inbox per active object, which receives the messages of all its senders (C1).
        let (to_road, road_inbox) = sync_channel(QUEUE);
        let (to_river, river_inbox) = sync_channel(QUEUE);
        let (to_span, span_inbox) = sync_channel(QUEUE);
        let (to_road_hardware, road_hardware_inbox) = sync_channel(QUEUE);
        let (to_river_hardware, river_hardware_inbox) = sync_channel(QUEUE);
        let (to_span_hardware, span_hardware_inbox) = sync_channel(QUEUE);
        let (to_traffic, traffic_inbox) = sync_channel(QUEUE); // the cars and boats: not an active object

        // Each sender gets its own copy of the queues it sends to (Figure 2).
        let road = (to_span.clone(), to_road_hardware.clone());
        let river = (to_span.clone(), to_river_hardware.clone());
        let span = (to_road.clone(), to_river.clone(), to_span_hardware);
        let road_hardware = (to_road, to_traffic.clone());
        let river_hardware = (to_river, to_traffic);
        let span_hardware = to_span;
        let Config { barrier_travel, span_travel } = config;
        let threads = vec![
            spawn(context, move |c| road_controller::run(timing, road_inbox, road.0, road.1, c)),
            spawn(context, move |c| river_controller::run(timing, river_inbox, river.0, river.1, c)),
            spawn(context, move |c| span_controller::run(span_inbox, span.0, span.1, span.2, c)),
            spawn(context, move |c| {
                road_hardware::run(barrier_travel, road_hardware_inbox, road_hardware.0, road_hardware.1, c)
            }),
            spawn(context, move |c| river_hardware::run(river_hardware_inbox, river_hardware.0, river_hardware.1, c)),
            spawn(context, move |c| span_hardware::run(span_travel, span_hardware_inbox, span_hardware, c)),
        ];
        Bridge {
            road: to_road_hardware,
            river: to_river_hardware,
            seen: traffic_inbox,
            threads,
            context: Arc::clone(context),
        }
    }

    /// Ends the run, and waits for the threads to finish.
    pub fn stop(self) {
        self.context.stop();
        self.threads.into_iter().for_each(join);
    }
}
