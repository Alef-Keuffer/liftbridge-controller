//! The scenario runner, the test driver of TEST.md, section 3: a `Scenario`,
//! which says what the cars and boats do and which movement is stuck, as read
//! from a scenario file, and `run`, which starts the bridge, plays the cars
//! and boats, and stops the bridge. The cars and boats are the environment,
//! not part of the system under test: they talk only to the fake hardware
//! (D4), the system never identifies them, and the log holds only the
//! controllers' messages.

use std::collections::VecDeque;
use std::sync::mpsc::{SyncSender, TryRecvError, TrySendError};
use std::sync::Arc;
use std::thread;

use liftbridge_rust::bridge::{Bridge, Config, Stuck};
use liftbridge_rust::messages::{Entry, RiverHardwareIn, RiverOut, RiverReply, RoadHardwareIn, RoadOut, RoadReply, SpanOut};
use liftbridge_rust::road_hardware::BARRIER_TRAVEL;
use liftbridge_rust::run_context::{RunContext, FINE_PER_MS, POLL};
use liftbridge_rust::span_hardware::SPAN_TRAVEL;
use liftbridge_rust::timing::Timing;
use liftbridge_rust::Millis;

// The test driver's times, unless the scenario file says otherwise (TEST.md, section 3.4).
pub const CAR_CROSS: Millis = 5_000;
pub const BOAT_ENTER: Millis = 5_000;
pub const BOAT_PASS: Millis = 10_000;
/// How long the log and the environment must stay quiet, with no action
/// planned, before a run ends.
pub const QUIET_TIME: Millis = 40_000;
/// A run that has not ended this long after the last time in its scenario
/// file stops there and fails.
pub const RUN_LIMIT: Millis = 300_000;

/// One car: when it reaches the road light, and its line in the file.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Car {
    pub at: Millis,
    pub line: usize,
}

/// One boat: when it reaches the approach, when it turns back, if it does,
/// and its line in the file.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Boat {
    pub at: Millis,
    pub turns_back: Option<Millis>,
    pub line: usize,
}

/// What the cars and boats do in one run, and the fake hardware's settings
/// (TEST.md, section 3.1).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Scenario {
    pub cars: Vec<Car>,
    pub boats: Vec<Boat>,
    pub car_cross: Millis,      // from entering the span to leaving it
    pub boat_enter: Millis,     // from the later of the green and becoming first waiting, to trying to pass
    pub boat_pass: Millis,      // from entering the channel to leaving it
    pub barrier_travel: Millis, // how long the barrier takes to move
    pub span_travel: Millis,    // how long the span takes to move
    pub stuck: Stuck,           // the movement never confirmed, if any
}

impl Scenario {
    /// Reads a scenario from text, as in the files in `scenarios/` (TEST.md,
    /// section 3.1). The parameters hold for the whole run, wherever they are
    /// written. Each `car` and `boat` line is one car or boat; its id only
    /// labels it in the file. Text after `#` is a comment. Travel times above
    /// the controllers' timeouts are accepted (S18, S19).
    ///
    /// ```text
    /// car_cross = 5000         # parameter (default CAR_CROSS)
    /// boat_enter = 5000        # parameter (default BOAT_ENTER)
    /// boat_pass = 10000        # parameter (default BOAT_PASS)
    /// barrier_travel = 4000    # parameter (default BARRIER_TRAVEL)
    /// span_travel = 15000      # parameter (default SPAN_TRAVEL)
    /// stuck = span 2           # parameter: barriers N or span N (default none)
    /// car 1 at 0                            # car 1 reaches the road light at 0 ms
    /// boat 1 at 10000                       # boat 1 reaches the approach at 10000 ms
    /// boat 2 at 30000 turns back at 40000   # and turns back at 40000 ms
    /// ```
    pub fn parse(text: &str) -> Result<Scenario, String> {
        let mut scenario = Scenario {
            cars: vec![],
            boats: vec![],
            car_cross: CAR_CROSS,
            boat_enter: BOAT_ENTER,
            boat_pass: BOAT_PASS,
            barrier_travel: BARRIER_TRAVEL,
            span_travel: SPAN_TRAVEL,
            stuck: Stuck::None,
        };
        for (n, line) in text.lines().enumerate() {
            let line_text = line.split('#').next().unwrap_or_default(); // drop the comment
            let bad = || format!("line {}: cannot read {:?}", n + 1, line_text.trim());
            let words: Vec<&str> = line_text.split_whitespace().collect();
            match words[..] {
                [] => {}
                ["stuck", "=", device, nth] => {
                    let nth = number(nth).filter(|&k| k > 0).ok_or_else(bad)? as usize;
                    scenario.stuck = match device {
                        "barriers" => Stuck::Barriers(nth),
                        "span" => Stuck::Span(nth),
                        _ => return Err(bad()),
                    };
                }
                [name, "=", ms] => {
                    let ms = number(ms).ok_or_else(bad)?;
                    let parameter = match name {
                        "car_cross" => &mut scenario.car_cross,
                        "boat_enter" => &mut scenario.boat_enter,
                        "boat_pass" => &mut scenario.boat_pass,
                        "barrier_travel" => &mut scenario.barrier_travel,
                        "span_travel" => &mut scenario.span_travel,
                        _ => return Err(bad()),
                    };
                    *parameter = ms;
                }
                ["car", _id, "at", ms] => scenario.cars.push(Car { at: number(ms).ok_or_else(bad)?, line: n }),
                ["boat", _id, "at", ms] => {
                    scenario.boats.push(Boat { at: number(ms).ok_or_else(bad)?, turns_back: None, line: n })
                }
                ["boat", _id, "at", ms, "turns", "back", "at", back] => {
                    let (at, back) = (number(ms).ok_or_else(bad)?, number(back).ok_or_else(bad)?);
                    if back < at {
                        return Err(bad());
                    }
                    scenario.boats.push(Boat { at, turns_back: Some(back), line: n });
                }
                _ => return Err(bad()),
            }
        }
        Ok(scenario)
    }

    /// The last time the file names: `RUN_LIMIT` counts from it.
    fn last_time(&self) -> Millis {
        let cars = self.cars.iter().map(|c| c.at);
        let boats = self.boats.iter().flat_map(|b| [Some(b.at), b.turns_back]).flatten();
        cars.chain(boats).max().unwrap_or(0)
    }

    /// The same scenario with every time divided by `speed`. Every time must
    /// be a multiple of `speed`, or the faster run would not be the same
    /// scenario.
    fn faster(&self, speed: Millis) -> Scenario {
        let scaled = |ms: Millis| {
            assert!(ms.is_multiple_of(speed), "{ms} ms is not a multiple of the speed, {speed}: it cannot run that much faster");
            ms / speed
        };
        Scenario {
            cars: self.cars.iter().map(|c| Car { at: scaled(c.at), ..*c }).collect(),
            boats: self.boats.iter().map(|b| Boat { at: scaled(b.at), turns_back: b.turns_back.map(scaled), ..*b }).collect(),
            car_cross: scaled(self.car_cross),
            boat_enter: scaled(self.boat_enter),
            boat_pass: scaled(self.boat_pass),
            barrier_travel: scaled(self.barrier_travel),
            span_travel: scaled(self.span_travel),
            stuck: self.stuck,
        }
    }
}

fn number(word: &str) -> Option<Millis> {
    word.parse().ok()
}

/// A finished run: the log in the bridge's time, and whether the run reached
/// `RUN_LIMIT`, which fails it.
#[derive(Clone, Debug)]
pub struct Run {
    pub trace: Vec<(Millis, Entry)>,
    pub limit_reached: bool,
}

/// Plays a scenario on real threads, `speed` times faster than real time,
/// and returns the log. It starts the bridge, plays the cars and boats on
/// the calling thread, and stops the bridge (TEST.md, section 3.1).
///
/// The bridge knows nothing of the speed (D9). This run divides every time
/// by `speed`: the controllers' `Timing`, the fake hardware's travel times
/// and the cars' and boats' times. Then it converts the log back to the
/// bridge's time, `elapsed_fine * speed / FINE_PER_MS`, multiplying before
/// the division, and multiplies every timer's duration by `speed`, so the log
/// is in the bridge's time, as if it had run in real time (TEST.md, section
/// 3.4). `speed` must divide 1000.
pub fn run(scenario: &Scenario, speed: Millis) -> Run {
    let timing = Timing::SPEC.faster(speed);
    let fast = scenario.faster(speed);
    let config = Config { barrier_travel: fast.barrier_travel, span_travel: fast.span_travel, stuck: fast.stuck };
    let limit = fast.last_time() + RUN_LIMIT / speed;

    let context = Arc::new(RunContext::new());
    let bridge = Bridge::start(timing, config, &context);
    let limit_reached = Traffic::new(&fast, &bridge, &context).play(QUIET_TIME / speed, limit);
    bridge.stop();
    Run { trace: slow(context.trace(), speed), limit_reached }
}

/// The log of a fast run, in the bridge's time.
fn slow(trace: Vec<(u64, Entry)>, speed: Millis) -> Vec<(Millis, Entry)> {
    let entry = |entry| match entry {
        Entry::RoadOut(RoadOut::StartTimer(ms)) => Entry::RoadOut(RoadOut::StartTimer(ms * speed)),
        Entry::RiverOut(RiverOut::StartTimer(ms)) => Entry::RiverOut(RiverOut::StartTimer(ms * speed)),
        Entry::SpanOut(SpanOut::StartTimer(ms)) => Entry::SpanOut(SpanOut::StartTimer(ms * speed)),
        entry => entry,
    };
    trace.into_iter().map(|(fine, e)| (fine * speed / FINE_PER_MS, entry(e))).collect()
}

/// What a car or a boat does next, and which one.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Action {
    CarAtLight(usize),    // the car reaches the road light
    CarLeaves(usize),     // the car drives off the far end of the span
    BoatArrives(usize),   // the boat reaches the approach
    BoatPasses(usize),    // the first boat waiting tries to pass the boat signal (a planned `Pass`)
    BoatTurnsBack(usize), // the boat turns back, if still at the approach
    BoatLeaves(usize),    // the boat leaves the channel
}

/// An action and when it is due. `order` breaks a tie: scenario-file order
/// for the file's own items, then the order the others were planned in.
#[derive(Clone, Copy, Debug)]
struct Planned {
    at: Millis,
    order: usize,
    action: Action,
}

/// Where a car is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum CarPlace {
    Coming,   // not yet at the road light
    AtLight,  // waiting at the road light for a green
    Entering, // its `Enter` is in flight
    OnSpan,
    Gone,
}

/// Where a boat is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum BoatPlace {
    Coming,  // not yet at the approach
    Waiting, // at the approach (its `Pass` may be in flight)
    InChannel,
    Gone, // left the channel, or turned back
}

/// The cars and boats of one run, played on the calling thread of `run`
/// (TEST.md, section 3.1).
struct Traffic<'a> {
    scenario: &'a Scenario,
    bridge: &'a Bridge,
    context: &'a RunContext,
    todo: Vec<Planned>,
    next_order: usize,
    last_action: Millis,
    // The road side.
    road_green: bool,
    cars: Vec<CarPlace>,
    entering: VecDeque<usize>, // cars whose `Enter` is in flight, oldest first
    road_replies: VecDeque<RoadReply>,
    // The river side.
    signal_green: bool,
    green_since: Millis,
    boats: Vec<BoatPlace>,
    approach: Vec<usize>, // boats at the approach, first waiting first
    first_since: Millis,  // when the first boat waiting became first
    pass_planned: Option<usize>,
    passing: VecDeque<usize>,  // boats whose `Pass` is in flight, oldest first
    turn_back_after: Vec<usize>, // boats whose turn-back waits for their `Pass` to resolve
    river_replies: VecDeque<RiverReply>,
}

impl<'a> Traffic<'a> {
    /// At rest the road light is green and the boat signal red, with no
    /// message from the fake hardware (AS3).
    fn new(scenario: &'a Scenario, bridge: &'a Bridge, context: &'a RunContext) -> Self {
        let mut todo = vec![];
        for (c, car) in scenario.cars.iter().enumerate() {
            todo.push(Planned { at: car.at, order: 2 * car.line, action: Action::CarAtLight(c) });
        }
        for (b, boat) in scenario.boats.iter().enumerate() {
            todo.push(Planned { at: boat.at, order: 2 * boat.line, action: Action::BoatArrives(b) });
            if let Some(back) = boat.turns_back {
                todo.push(Planned { at: back, order: 2 * boat.line + 1, action: Action::BoatTurnsBack(b) });
            }
        }
        let next_order = todo.iter().map(|p| p.order + 1).max().unwrap_or(0);
        Traffic {
            scenario,
            bridge,
            context,
            todo,
            next_order,
            last_action: 0,
            road_green: true,
            cars: vec![CarPlace::Coming; scenario.cars.len()],
            entering: VecDeque::new(),
            road_replies: VecDeque::new(),
            signal_green: false,
            green_since: 0,
            boats: vec![BoatPlace::Coming; scenario.boats.len()],
            approach: vec![],
            first_since: 0,
            pass_planned: None,
            passing: VecDeque::new(),
            turn_back_after: vec![],
            river_replies: VecDeque::new(),
        }
    }

    /// Plays the run until it ends: no planned action, nothing in flight, and
    /// the log and the environment quiet for `quiet`. Returns whether it
    /// stopped at `limit` instead, which fails the run.
    fn play(mut self, quiet: Millis, limit: Millis) -> bool {
        loop {
            self.handle_replies();
            let now = self.context.now();
            while let Some(planned) = self.take_due(now) {
                self.handle_replies(); // a reply already queued is applied first
                self.last_action = self.context.now();
                self.act(planned.action);
            }
            self.handle_replies();
            let now = self.context.now();
            if now >= limit {
                return true;
            }
            let planned = !self.todo.is_empty() || !self.entering.is_empty() || !self.passing.is_empty();
            if !planned && now >= self.context.last_logged().max(self.last_action) + quiet {
                return false;
            }
            thread::sleep(POLL);
        }
    }

    /// The earliest due action, if any, taken off the plan.
    fn take_due(&mut self, now: Millis) -> Option<Planned> {
        let (i, _) = self.todo.iter().enumerate().filter(|(_, p)| p.at <= now).min_by_key(|(_, p)| (p.at, p.order))?;
        Some(self.todo.swap_remove(i))
    }

    fn plan(&mut self, at: Millis, action: Action) {
        self.todo.push(Planned { at, order: self.next_order, action });
        self.next_order += 1;
    }

    fn unplan(&mut self, action: Action) {
        self.todo.retain(|p| p.action != action);
    }

    fn act(&mut self, action: Action) {
        let now = self.context.now();
        match action {
            Action::CarAtLight(c) if self.road_green => self.enter(c),
            Action::CarAtLight(c) => self.cars[c] = CarPlace::AtLight,
            Action::CarLeaves(c) => {
                self.cars[c] = CarPlace::Gone;
                self.send_road(RoadHardwareIn::Leave);
            }
            Action::BoatArrives(b) => {
                self.boats[b] = BoatPlace::Waiting;
                self.approach.push(b);
                if self.approach.len() == 1 {
                    self.first_since = now; // arriving at a clear approach is becoming first
                }
                self.send_river(RiverHardwareIn::Arrive);
                self.plan_pass();
            }
            Action::BoatPasses(b) => {
                self.pass_planned = None;
                self.passing.push_back(b);
                self.send_river(RiverHardwareIn::Pass);
            }
            Action::BoatTurnsBack(b) if self.boats[b] == BoatPlace::Waiting && self.passing.contains(&b) => {
                self.turn_back_after.push(b); // it waits for its `Pass` to resolve
            }
            Action::BoatTurnsBack(b) if self.boats[b] == BoatPlace::Waiting => self.turn_back(b),
            Action::BoatTurnsBack(_) => {} // it has passed the boat signal: it goes on
            Action::BoatLeaves(b) => {
                self.boats[b] = BoatPlace::Gone;
                self.send_river(RiverHardwareIn::Leave);
            }
        }
    }

    /// A car tries to pass the road light: its `Enter` is in flight until the
    /// road hardware answers.
    fn enter(&mut self, c: usize) {
        self.cars[c] = CarPlace::Entering;
        self.entering.push_back(c);
        self.send_road(RoadHardwareIn::Enter);
    }

    /// A boat at the approach turns back, whatever the boat signal.
    fn turn_back(&mut self, b: usize) {
        let was_first = self.approach.first() == Some(&b);
        self.boats[b] = BoatPlace::Gone;
        self.approach.retain(|&w| w != b);
        if self.pass_planned == Some(b) {
            self.pass_planned = None;
            self.unplan(Action::BoatPasses(b));
        }
        self.send_river(RiverHardwareIn::TurnBack);
        if was_first {
            self.first_since = self.context.now();
            self.plan_pass();
        }
    }

    /// While the boat signal is green, the first boat waiting, with no `Pass`
    /// planned or in flight, plans one `boat_enter` after the later of the
    /// green and its becoming first.
    fn plan_pass(&mut self) {
        let Some(&first) = self.approach.first() else { return };
        if self.signal_green && self.pass_planned.is_none() && !self.passing.contains(&first) {
            self.pass_planned = Some(first);
            self.plan(self.green_since.max(self.first_since) + self.scenario.boat_enter, Action::BoatPasses(first));
        }
    }

    /// Reads every reply already queued, then applies them in order.
    fn handle_replies(&mut self) {
        self.read_replies();
        while let Some(reply) = self.road_replies.pop_front() {
            self.on_road_reply(reply);
            self.read_replies();
        }
        while let Some(reply) = self.river_replies.pop_front() {
            self.on_river_reply(reply);
            self.read_replies();
        }
    }

    /// Moves every queued reply off the reply queues, so the hardware never
    /// waits on a full one.
    fn read_replies(&mut self) {
        loop {
            match self.bridge.road_replies.try_recv() {
                Ok(reply) => self.road_replies.push_back(reply),
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => panic!("the road hardware stopped before the end of the run"),
            }
        }
        loop {
            match self.bridge.river_replies.try_recv() {
                Ok(reply) => self.river_replies.push_back(reply),
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => panic!("the river hardware stopped before the end of the run"),
            }
        }
    }

    fn on_road_reply(&mut self, reply: RoadReply) {
        match reply {
            RoadReply::Green => {
                self.road_green = true;
                let waiting: Vec<usize> = (0..self.cars.len()).filter(|&c| self.cars[c] == CarPlace::AtLight).collect();
                for c in waiting {
                    self.enter(c); // in file order
                }
            }
            RoadReply::Red => self.road_green = false,
            RoadReply::Entered => {
                let c = self.entering.pop_front().expect("an Entered answers an Enter in flight");
                self.cars[c] = CarPlace::OnSpan;
                self.plan(self.context.now() + self.scenario.car_cross, Action::CarLeaves(c));
            }
            RoadReply::Stopped => {
                let c = self.entering.pop_front().expect("a Stopped answers an Enter in flight");
                self.cars[c] = CarPlace::AtLight; // it tries again on the next green
            }
        }
    }

    fn on_river_reply(&mut self, reply: RiverReply) {
        let now = self.context.now();
        match reply {
            RiverReply::Green => {
                self.signal_green = true;
                self.green_since = now;
                self.plan_pass();
            }
            RiverReply::Red => {
                self.signal_green = false;
                if let Some(b) = self.pass_planned.take() {
                    self.unplan(Action::BoatPasses(b)); // a planned `Pass` is cancelled; one in flight is not
                }
            }
            RiverReply::Passed => {
                let b = self.passing.pop_front().expect("a Passed answers a Pass in flight");
                let was_first = self.approach.first() == Some(&b);
                self.boats[b] = BoatPlace::InChannel;
                self.approach.retain(|&w| w != b);
                self.unplan(Action::BoatTurnsBack(b));
                self.turn_back_after.retain(|&w| w != b);
                self.plan(now + self.scenario.boat_pass, Action::BoatLeaves(b));
                if was_first {
                    self.first_since = now; // the next boat at the approach is first now
                    self.plan_pass();
                }
            }
            RiverReply::Stopped => {
                let b = self.passing.pop_front().expect("a Stopped answers a Pass in flight");
                if self.turn_back_after.contains(&b) {
                    self.turn_back_after.retain(|&w| w != b);
                    self.turn_back(b);
                } else {
                    self.plan_pass(); // it waits at the approach for the next green
                }
            }
        }
    }

    fn send_road(&mut self, msg: RoadHardwareIn) {
        let to = self.bridge.road.clone();
        self.send(&to, msg);
    }

    fn send_river(&mut self, msg: RiverHardwareIn) {
        let to = self.bridge.river.clone();
        self.send(&to, msg);
    }

    /// Sends to a hardware inbox without blocking while a reply is unread: if
    /// the inbox is full, the replies are read, and the send tried again.
    fn send<T>(&mut self, to: &SyncSender<T>, msg: T) {
        let mut msg = msg;
        loop {
            match to.try_send(msg) {
                Ok(()) => return,
                Err(TrySendError::Full(back)) => {
                    msg = back;
                    self.read_replies();
                    thread::sleep(POLL);
                }
                Err(TrySendError::Disconnected(_)) => panic!("the hardware stopped before the end of the run"),
            }
        }
    }
}

/// The example of TEST.md, section 3.1, with every item and parameter.
#[test]
fn reads_every_item_of_a_scenario_file() {
    let text = "car_cross = 40000   # a comment\n\
                boat_enter = 19000\n\
                boat_pass = 12000\n\
                barrier_travel = 8000\n\
                span_travel = 25000\n\
                stuck = span 2\n\
                \n\
                # a whole-line comment\n\
                car 1 at 0\n\
                boat 1 at 10000\n\
                boat 2 at 30000 turns back at 40000\n";
    let scenario = Scenario::parse(text).expect("a valid scenario");
    assert_eq!(scenario.cars, vec![Car { at: 0, line: 8 }]);
    assert_eq!(
        scenario.boats,
        vec![Boat { at: 10_000, turns_back: None, line: 9 }, Boat { at: 30_000, turns_back: Some(40_000), line: 10 }]
    );
    assert_eq!((scenario.car_cross, scenario.boat_enter, scenario.boat_pass), (40_000, 19_000, 12_000));
    assert_eq!((scenario.barrier_travel, scenario.span_travel), (8_000, 25_000), "travel above the timeouts is accepted");
    assert_eq!(scenario.stuck, Stuck::Span(2));
    assert_eq!(Scenario::parse("stuck = barriers 1").expect("a valid scenario").stuck, Stuck::Barriers(1));
    assert_eq!(scenario.last_time(), 40_000);
}

/// Unknown or withdrawn items are an error, with the line.
#[test]
fn rejects_an_unknown_item() {
    let error = Scenario::parse("car 1 at 0\ncar_reach = 0\n").expect_err("car_reach is withdrawn");
    assert!(error.starts_with("line 2:"), "{error}");
    assert!(Scenario::parse("boat_reach = 0").is_err(), "boat_reach is withdrawn");
    assert!(Scenario::parse("stuck = road 1").is_err(), "no such device");
    assert!(Scenario::parse("stuck = span 0").is_err(), "movements count from 1");
    assert!(Scenario::parse("boat 1 at 5000 turns back at 1000").is_err(), "turns back before it arrives");
}

/// Missing parameters take the defaults of TEST.md, section 3.4.
#[test]
fn takes_the_default_times() {
    let scenario = Scenario::parse("boat 1 at 0").expect("a valid scenario");
    assert_eq!((scenario.car_cross, scenario.boat_enter, scenario.boat_pass), (5_000, 5_000, 10_000));
    assert_eq!((scenario.barrier_travel, scenario.span_travel, scenario.stuck), (4_000, 15_000, Stuck::None));
}
