/// Time in milliseconds.
pub type Millis = u64;

pub mod bridge; // the system: starts the three controllers and the fake hardware, and stops them
pub mod messages; // every message and log entry
pub mod river_controller; // the river controller: its decisions, its thread
pub mod river_hardware; // fake hardware of the river side, on its own thread
pub mod road_controller; // the road controller: its decisions, its thread
pub mod road_hardware; // fake hardware of the road side, on its own thread
pub mod run_context; // what all threads of a run share: clock, event log, stop flag
pub mod span_controller; // the span controller: its decisions, its thread
pub mod span_hardware; // fake hardware of the span, on its own thread
pub mod timing; // the required times of SPEC.md, and the controllers' times
