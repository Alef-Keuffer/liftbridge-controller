//! The context of one run: what all its threads share (the clock, the event
//! log and the stop flag), and helpers for channels, timers and threads.
//! Every message a controller receives or sends is logged with its time, so
//! tests can check the whole system afterwards (D8).
//!
//! One `RunContext` is created per run, by the test driver, inside an `Arc`:
//! every thread holds a reference to it, and it lives until the last one has
//! finished. Nothing else is shared between threads: components talk only
//! through channels (C1). Each part is shared safely in its own way:
//!
//! - the clock: `start` is set before any thread starts, and only read, so it
//!   needs no lock;
//! - the event log: in a `Mutex`, so one thread at a time adds to it;
//! - the stop flag: an `AtomicBool`, set once by `Bridge::stop` and read by
//!   every thread at least every `POLL`.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError, SyncSender};
use std::sync::{Arc, Mutex, PoisonError};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use crate::messages::Entry;
use crate::Millis; // from lib.rs

/// How long an idle thread waits for a message before it checks whether it
/// must stop, and delivers what is due. Real time, even in a fast run.
pub const POLL: Duration = Duration::from_millis(2);
/// Channel capacity. Each thread has at most a few messages in flight.
pub const QUEUE: usize = 16;

/// The event log: each message with the time it was logged.
pub type Trace = Vec<(Millis, Entry)>;

/// A finished run. `end` is when it stopped, which is later than the last
/// entry: a run ends once the log has been quiet for a while.
#[derive(Clone, Debug)]
pub struct Run {
    pub trace: Trace,
    pub end: Millis,
}

/// The state shared by all threads of one run (see the module comment).
pub struct RunContext {
    start: Instant,      // the start of the run: time 0
    trace: Mutex<Trace>, // the event log; one thread at a time adds to it
    stop: AtomicBool,    // set once, at the end of the run
}

impl RunContext {
    /// Starts the clock at time 0, with an empty log.
    pub fn new() -> Self {
        RunContext { start: Instant::now(), trace: Mutex::new(vec![]), stop: AtomicBool::new(false) }
    }

    /// The time now, in milliseconds since the start of the run.
    pub fn now(&self) -> Millis {
        self.start.elapsed().as_millis() as Millis
    }

    /// Adds `entry` to the log, with the time now.
    ///
    /// The time is read after taking the lock, not before, so the log is
    /// always in time order: a thread that read the time earlier but got the
    /// lock later could otherwise add an older time after a newer one. If
    /// another thread panicked while holding the lock, the log is still used
    /// as it is (a panic must not hide the rest of the run).
    pub fn log(&self, entry: Entry) {
        let mut trace = self.trace.lock().unwrap_or_else(PoisonError::into_inner);
        trace.push((self.now(), entry));
    }

    /// The time of the last entry in the log, or 0 if it is empty: the test
    /// driver ends a run once the log has been quiet long enough.
    pub fn last_logged(&self) -> Millis {
        let trace = self.trace.lock().unwrap_or_else(PoisonError::into_inner);
        trace.last().map_or(0, |&(t, _)| t)
    }

    /// Tells every thread to finish. Called once, by `Bridge::stop`, when
    /// the run is over.
    pub fn stop(&self) {
        self.stop.store(true, Ordering::SeqCst);
    }

    /// Whether the run is over. Each thread checks this at least every
    /// `POLL`, and returns when it is true.
    pub fn stopped(&self) -> bool {
        self.stop.load(Ordering::SeqCst)
    }

    /// The log, for the tests to check, once every thread has finished.
    pub fn run(&self, end: Millis) -> Run {
        Run { trace: self.trace.lock().unwrap_or_else(PoisonError::into_inner).clone(), end }
    }
}

impl Default for RunContext {
    fn default() -> Self {
        Self::new()
    }
}

/// What a controller's thread gets from its inbox and its timer.
pub enum Next<T> {
    Message(T), // a message from the inbox
    Timeout,    // the timer has run out; it is now stopped
    Idle,       // nothing yet: check the stop flag, and wait again
    Closed,     // every sender is gone: the run is over
}

/// Waits at most `POLL` for a message in `inbox`, or for `deadline`, the
/// controller's one timer (D15). A timer that runs out is stopped, so it
/// fires once; `None` is a stopped timer, which never fires.
// Implements: D15
pub fn next<T>(inbox: &Receiver<T>, deadline: &mut Option<Instant>) -> Next<T> {
    let wait = deadline.map_or(POLL, |d| d.saturating_duration_since(Instant::now()).min(POLL));
    match inbox.recv_timeout(wait) {
        Ok(message) => Next::Message(message),
        Err(RecvTimeoutError::Timeout) if deadline.is_some_and(|d| Instant::now() >= d) => {
            *deadline = None;
            Next::Timeout
        }
        Err(RecvTimeoutError::Timeout) => Next::Idle,
        Err(RecvTimeoutError::Disconnected) => Next::Closed,
    }
}

/// The deadline of a timer started now for `ms`. The caller logs the
/// `StartTimer` before it calls this, so a timer never fires early with
/// respect to the log (TEST.md, section 3.4).
pub fn deadline_in(ms: Millis) -> Option<Instant> {
    Some(Instant::now() + Duration::from_millis(ms))
}

/// Sends `msg` to another object's inbox. If the inbox is full, this waits
/// until there is room. A send fails only when the receiving thread has
/// returned. At the end of a run that is expected, and the message is no
/// longer needed; before it, the receiver has panicked, so this panics too,
/// and the test fails.
pub fn send<T>(to: &SyncSender<T>, msg: T, context: &RunContext) {
    if to.send(msg).is_err() && !context.stopped() {
        panic!("a receiving thread returned before the end of the run");
    }
}

/// Starts a thread that runs `body` with its own reference to `context`.
pub fn spawn(context: &Arc<RunContext>, body: impl FnOnce(&RunContext) + Send + 'static) -> JoinHandle<()> {
    let context = Arc::clone(context);
    thread::spawn(move || body(&context))
}

/// Waits for a thread to finish. If it panicked, this panics too, so that a
/// test fails.
pub fn join(thread: JoinHandle<()>) {
    if let Err(panic) = thread.join() {
        std::panic::resume_unwind(panic);
    }
}
