//! The system: the road controller, the river controller and the span
//! controller, and the fake hardware of the road, the river and the span,
//! the six active objects of SPEC.md, section 3.1. `Bridge::start` creates
//! the eight queues (six inboxes and two reply queues), gives each object the
//! queues it sends to, and starts the threads: it is the communication
//! diagram (Figure 2) in code. It knows nothing of the scenario.
//!
//! The bridge's boundary is what a car or a boat does and sees (SPEC.md,
//! section 2.3): cars try to enter the span and leave it, boats arrive at the
//! approach, try to pass the boat signal, leave the channel or turn back,
//! all at the fake hardware; and they see the road light, the boat signal and
//! the outcome of each try. On a real bridge, the software of the real
//! devices would replace the three hardware modules, behind the same queues,
//! and the rest of this file would not change.

use std::sync::mpsc::{sync_channel, Receiver, SyncSender};
use std::sync::Arc;
use std::thread::JoinHandle;

use crate::messages::{RiverHardwareIn, RiverReply, RoadHardwareIn, RoadReply};
use crate::run_context::{join, spawn, RunContext, QUEUE};
use crate::timing::Timing;
use crate::{river_controller, river_hardware, road_controller, road_hardware, span_controller, span_hardware};
use crate::Millis;

/// Which movement, if any, is never confirmed (TEST.md, section 3.1: `stuck`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stuck {
    None,
    Barriers(usize), // the barrier's nth movement
    Span(usize),     // the span's nth movement
}

/// The fake hardware's settings (TEST.md, section 3.4). The usual travel
/// times are `road_hardware::BARRIER_TRAVEL` and `span_hardware::SPAN_TRAVEL`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Config {
    pub barrier_travel: Millis, // how long the barrier takes to go down or up
    pub span_travel: Millis,    // how long the span takes to rise or lower
    pub stuck: Stuck,           // the fault, if any
}

/// A running bridge.
pub struct Bridge {
    /// Its inputs from the cars, at the road hardware: `Enter` and `Leave`.
    pub road: SyncSender<RoadHardwareIn>,
    /// Its inputs from the boats, at the river hardware: `Arrive`,
    /// `TurnBack`, `Pass` and `Leave`.
    pub river: SyncSender<RiverHardwareIn>,
    /// Its replies to the cars: the road light, `Entered` and `Stopped`.
    pub road_replies: Receiver<RoadReply>,
    /// Its replies to the boats: the boat signal, `Passed` and `Stopped`.
    pub river_replies: Receiver<RiverReply>,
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
        // Six bounded inboxes, one per active object, each receiving the messages of all its senders (C1).
        let (to_road, road_inbox) = sync_channel(QUEUE);
        let (to_river, river_inbox) = sync_channel(QUEUE);
        let (to_span, span_inbox) = sync_channel(QUEUE);
        let (to_road_hardware, road_hardware_inbox) = sync_channel(QUEUE);
        let (to_river_hardware, river_hardware_inbox) = sync_channel(QUEUE);
        let (to_span_hardware, span_hardware_inbox) = sync_channel(QUEUE);
        // Two bounded reply queues, from the road and river hardware to the cars and boats.
        let (to_cars, road_replies) = sync_channel(QUEUE);
        let (to_boats, river_replies) = sync_channel(QUEUE);

        // Each sender gets its own copy of the queues it sends to (Figure 2).
        let (road_to_span, road_to_hardware) = (to_span.clone(), to_road_hardware.clone());
        let (river_to_span, river_to_hardware) = (to_span.clone(), to_river_hardware.clone());
        let (span_to_road, span_to_river, span_to_hardware) = (to_road.clone(), to_river.clone(), to_span_hardware);
        let (road_hardware_to_road, river_hardware_to_river, span_hardware_to_span) = (to_road, to_river, to_span);
        let Config { barrier_travel, span_travel, stuck } = config;
        let (barriers_stuck, span_stuck) = match stuck {
            Stuck::None => (None, None),
            Stuck::Barriers(n) => (Some(n), None),
            Stuck::Span(n) => (None, Some(n)),
        };
        let threads = vec![
            spawn(context, move |c| road_controller::run(timing, road_inbox, road_to_span, road_to_hardware, c)),
            spawn(context, move |c| river_controller::run(timing, river_inbox, river_to_span, river_to_hardware, c)),
            spawn(context, move |c| {
                span_controller::run(timing, span_inbox, span_to_road, span_to_river, span_to_hardware, c)
            }),
            spawn(context, move |c| {
                road_hardware::run(barrier_travel, barriers_stuck, road_hardware_inbox, road_hardware_to_road, to_cars, c)
            }),
            spawn(context, move |c| river_hardware::run(river_hardware_inbox, river_hardware_to_river, to_boats, c)),
            spawn(context, move |c| {
                span_hardware::run(span_travel, span_stuck, span_hardware_inbox, span_hardware_to_span, c)
            }),
        ];
        Bridge {
            road: to_road_hardware,
            river: to_river_hardware,
            road_replies,
            river_replies,
            threads,
            context: Arc::clone(context),
        }
    }

    /// Ends the run: sets the stop flag, and returns once every thread has
    /// finished, so no thread sends, receives or logs after it returns.
    pub fn stop(self) {
        self.context.stop();
        self.threads.into_iter().for_each(join);
    }
}
