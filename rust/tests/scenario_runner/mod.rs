//! The scenario runner, the test driver of TEST.md, section 3: a `Scenario`,
//! which says what the cars and boats do, as read from a scenario file, and
//! `run`, which starts the bridge, plays the cars and boats, and stops the
//! bridge. The cars and boats are the environment, not part of the system
//! under test: they talk only to the fake hardware (D4), the system never
//! identifies them, and the log holds only the controllers' messages.

use std::sync::mpsc::RecvTimeoutError;
use std::sync::Arc;

use liftbridge_rust::bridge::{Bridge, Config};
use liftbridge_rust::messages::{Entry, Light, RiverHardwareIn, RiverOut, RoadHardwareIn, RoadOut, Seen};
use liftbridge_rust::road_hardware::BARRIER_TRAVEL;
use liftbridge_rust::run_context::{send, Run, RunContext, POLL};
use liftbridge_rust::span_hardware::SPAN_TRAVEL;
use liftbridge_rust::timing::Timing;
use liftbridge_rust::Millis;

// The test driver's times, unless the scenario file says otherwise (TEST.md, section 3.4).
pub const CAR_REACH: Millis = 0;
pub const CAR_CROSS: Millis = 5_000;
pub const BOAT_ENTER: Millis = 5_000;
pub const BOAT_REACH: Millis = 0;
pub const BOAT_PASS: Millis = 10_000;
/// How long the log must stay quiet, with no car or boat action planned,
/// before a run ends: more than the longest timer, `NEXT_OPENING_DELAY`.
pub const QUIET_TIME: Millis = 60_000;

/// One car: when it reaches the road light.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Car {
    pub at: Millis,
}

/// One boat: when it reaches the approach, and when it turns back, if it does.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Boat {
    pub at: Millis,
    pub turns_back: Option<Millis>,
}

/// What the cars and boats do in one run, and the fake hardware's travel
/// times (TEST.md, section 3.1).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Scenario {
    pub cars: Vec<Car>,
    pub boats: Vec<Boat>,
    pub car_reach: Millis,      // from passing the road light to being seen on the span
    pub car_cross: Millis,      // from driving onto the span to driving off it
    pub boat_enter: Millis,     // from the boat signal turning green to the boat passing it
    pub boat_reach: Millis,     // from passing the boat signal to being seen in the channel
    pub boat_pass: Millis,      // from entering the channel to leaving it
    pub barrier_travel: Millis, // how long the barriers take to move
    pub span_travel: Millis,    // how long the span takes to move
}

impl Scenario {
    /// Reads a scenario from text, as in the files in `scenarios/` (TEST.md,
    /// section 3.1). The parameters hold for the whole run, wherever they are
    /// written. Each `car` and `boat` line is one car or boat; its id only
    /// labels it in the file. Text after `#` is a comment.
    ///
    /// ```text
    /// car_reach = 0            # parameter (default CAR_REACH)
    /// car_cross = 5000         # parameter (default CAR_CROSS)
    /// boat_enter = 5000        # parameter (default BOAT_ENTER)
    /// boat_reach = 0           # parameter (default BOAT_REACH)
    /// boat_pass = 10000        # parameter (default BOAT_PASS)
    /// barrier_travel = 4000    # parameter (default BARRIER_TRAVEL)
    /// span_travel = 15000      # parameter (default SPAN_TRAVEL)
    /// car 1 at 0                            # car 1 reaches the road light at 0 ms
    /// boat 1 at 10000                       # boat 1 reaches the approach at 10000 ms
    /// boat 2 at 30000 turns back at 40000   # and turns back at 40000 ms
    /// ```
    pub fn parse(text: &str) -> Result<Scenario, String> {
        let mut scenario = Scenario {
            cars: vec![],
            boats: vec![],
            car_reach: CAR_REACH,
            car_cross: CAR_CROSS,
            boat_enter: BOAT_ENTER,
            boat_reach: BOAT_REACH,
            boat_pass: BOAT_PASS,
            barrier_travel: BARRIER_TRAVEL,
            span_travel: SPAN_TRAVEL,
        };
        for (n, line) in text.lines().enumerate() {
            let line = line.split('#').next().unwrap_or_default(); // drop the comment
            let bad = || format!("line {}: cannot read {:?}", n + 1, line.trim());
            let words: Vec<&str> = line.split_whitespace().collect();
            match words[..] {
                [] => {}
                [name, "=", ms] => {
                    let ms = number(ms).ok_or_else(bad)?;
                    let parameter = match name {
                        "car_reach" => &mut scenario.car_reach,
                        "car_cross" => &mut scenario.car_cross,
                        "boat_enter" => &mut scenario.boat_enter,
                        "boat_reach" => &mut scenario.boat_reach,
                        "boat_pass" => &mut scenario.boat_pass,
                        "barrier_travel" => &mut scenario.barrier_travel,
                        "span_travel" => &mut scenario.span_travel,
                        _ => return Err(bad()),
                    };
                    *parameter = ms;
                }
                ["car", _id, "at", ms] => scenario.cars.push(Car { at: number(ms).ok_or_else(bad)? }),
                ["boat", _id, "at", ms] => scenario.boats.push(Boat { at: number(ms).ok_or_else(bad)?, turns_back: None }),
                ["boat", _id, "at", ms, "turns", "back", "at", back] => {
                    let (at, back) = (number(ms).ok_or_else(bad)?, number(back).ok_or_else(bad)?);
                    if back < at {
                        return Err(bad());
                    }
                    scenario.boats.push(Boat { at, turns_back: Some(back) });
                }
                _ => return Err(bad()),
            }
        }
        Ok(scenario)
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
            cars: self.cars.iter().map(|c| Car { at: scaled(c.at) }).collect(),
            boats: self.boats.iter().map(|b| Boat { at: scaled(b.at), turns_back: b.turns_back.map(scaled) }).collect(),
            car_reach: scaled(self.car_reach),
            car_cross: scaled(self.car_cross),
            boat_enter: scaled(self.boat_enter),
            boat_reach: scaled(self.boat_reach),
            boat_pass: scaled(self.boat_pass),
            barrier_travel: scaled(self.barrier_travel),
            span_travel: scaled(self.span_travel),
        }
    }
}

fn number(word: &str) -> Option<Millis> {
    word.parse().ok()
}

/// Plays a scenario on real threads, `speed` times faster than real time,
/// and returns the log. It starts the bridge, plays the cars and boats on
/// the calling thread, and stops the bridge.
///
/// The bridge knows nothing of the speed (D9). This run divides every time
/// by `speed`: the controllers' `Timing`, the fake hardware's travel times
/// and the cars' and boats' times. Then it multiplies the times in the log,
/// and the timers' durations, by `speed`, so the log is in the bridge's
/// time, as if it had run in real time (TEST.md, section 3.4). `speed` must
/// divide 1000, so that the required times divide exactly.
pub fn run(scenario: &Scenario, speed: Millis) -> Run {
    assert!(speed > 0 && 1_000 % speed == 0, "speed must divide 1000, not {speed}");
    let scaled = |ms: Millis| ms / speed;
    let spec = Timing::SPEC;
    let timing = Timing {
        clearance_time: scaled(spec.clearance_time),
        boat_give_up: scaled(spec.boat_give_up),
        channel_clearance: scaled(spec.channel_clearance),
        next_opening_delay: scaled(spec.next_opening_delay),
    };
    let fast = scenario.faster(speed);
    let config = Config { barrier_travel: fast.barrier_travel, span_travel: fast.span_travel };

    let context = Arc::new(RunContext::new());
    let bridge = Bridge::start(timing, config, &context);
    let end = traffic(&fast, scaled(QUIET_TIME), &bridge, &context);
    bridge.stop();
    slow(context.run(end), speed)
}

/// The log of a fast run, in the bridge's time: its times, and the timers'
/// durations, multiplied by `speed`.
fn slow(run: Run, speed: Millis) -> Run {
    let entry = |entry| match entry {
        Entry::RoadOut(RoadOut::StartTimer(ms)) => Entry::RoadOut(RoadOut::StartTimer(ms * speed)),
        Entry::RiverOut(RiverOut::StartTimer(ms)) => Entry::RiverOut(RiverOut::StartTimer(ms * speed)),
        entry => entry,
    };
    Run { trace: run.trace.into_iter().map(|(t, e)| (t * speed, entry(e))).collect(), end: run.end * speed }
}

/// What a car or a boat does, and which one.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Action {
    CarAtLight(usize),        // the car reaches the road light
    CarEnters(usize),         // the car drives onto the span
    CarLeaves(usize),         // the car drives off the span
    BoatArrives(usize),       // the boat reaches the approach
    BoatPasses(usize, usize), // the boat passes the boat signal, if it is still the green with this number
    BoatEnters(usize),        // the boat is seen in the channel
    BoatLeaves(usize),        // the boat leaves the channel
    BoatTurnsBack(usize),     // the boat leaves the approach, unless it has passed the boat signal
}

/// Where a boat is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Place {
    Coming,   // not yet at the approach
    Waiting,  // at the approach
    Passed,   // past the boat signal: in the channel, or gone through it
    TurnedBack,
}

/// The cars and boats, on the calling thread of `run` (TEST.md, section 3.1).
///
/// A car that reaches the road light while it is green passes it, and drives
/// onto the span `car_reach` later (AS7); while it is red, the car waits, and
/// passes it when it turns green (AS1). It drives off the span `car_cross`
/// after driving onto it.
///
/// A boat that reaches the approach is seen there at once. When the boat
/// signal turns green, the first boat waiting passes it `boat_enter` later,
/// leaving the approach, and the channel sensor sees it `boat_reach` after
/// that (D17, AS6); it leaves the channel `boat_pass` after entering it. A
/// boat that has seen the signal turn red before it passes it stays at the
/// approach, and waits for the next green (E1). A boat that turns back leaves
/// the approach at that time, unless it has passed the boat signal by then,
/// and does nothing more.
///
/// At rest the road light is green and the boat signal red (AS3). Returns
/// when the run ends (TEST.md, section 3.1): no action is planned, and the
/// log has been quiet for `quiet`. The last action counts as activity too:
/// its sensor's message is logged a moment after it, so a run whose log was
/// already quiet would otherwise end before that message.
fn traffic(scenario: &Scenario, quiet: Millis, bridge: &Bridge, context: &RunContext) -> Millis {
    let mut road_green = true;
    let mut signal_green = false;
    let mut greens = 0; // how many times the boat signal has turned green
    let mut at_red: Vec<usize> = vec![]; // cars waiting at the road light
    let mut places = vec![Place::Coming; scenario.boats.len()];
    let mut approach: Vec<usize> = vec![]; // boats waiting at the approach, first come first
    let mut last_action = 0;

    // What the cars and boats will do, and when.
    let mut todo: Vec<(Millis, Action)> = vec![];
    todo.extend(scenario.cars.iter().enumerate().map(|(c, car)| (car.at, Action::CarAtLight(c))));
    for (b, boat) in scenario.boats.iter().enumerate() {
        todo.push((boat.at, Action::BoatArrives(b)));
        if let Some(back) = boat.turns_back {
            todo.push((back, Action::BoatTurnsBack(b)));
        }
    }

    loop {
        // Do what is due, in time order.
        let now = context.now();
        let (mut due, later): (Vec<_>, Vec<_>) = todo.into_iter().partition(|&(t, _)| t <= now);
        todo = later;
        due.sort_by_key(|&(t, _)| t);
        for &(_, action) in &due {
            match action {
                Action::CarAtLight(c) if road_green => todo.push((now + scenario.car_reach, Action::CarEnters(c))),
                Action::CarAtLight(c) => at_red.push(c),
                Action::CarEnters(c) => {
                    send(&bridge.road, RoadHardwareIn::Enter, context);
                    todo.push((now + scenario.car_cross, Action::CarLeaves(c)));
                }
                Action::CarLeaves(_) => send(&bridge.road, RoadHardwareIn::Leave, context),
                Action::BoatArrives(b) => {
                    places[b] = Place::Waiting;
                    approach.push(b);
                    send(&bridge.river, RiverHardwareIn::Arrive, context);
                }
                Action::BoatPasses(b, green) if places[b] == Place::Waiting && signal_green && green == greens => {
                    places[b] = Place::Passed;
                    approach.retain(|&w| w != b);
                    send(&bridge.river, RiverHardwareIn::Depart, context);
                    todo.push((now + scenario.boat_reach, Action::BoatEnters(b)));
                }
                Action::BoatPasses(..) => {} // it saw the signal turn red, or turned back: it stays, or is gone
                Action::BoatEnters(b) => {
                    send(&bridge.river, RiverHardwareIn::Enter, context);
                    todo.push((now + scenario.boat_pass, Action::BoatLeaves(b)));
                }
                Action::BoatLeaves(_) => send(&bridge.river, RiverHardwareIn::Leave, context),
                Action::BoatTurnsBack(b) if places[b] == Place::Waiting => {
                    places[b] = Place::TurnedBack;
                    approach.retain(|&w| w != b);
                    send(&bridge.river, RiverHardwareIn::Depart, context);
                }
                Action::BoatTurnsBack(_) => {} // it has passed the boat signal: it goes on
            }
        }
        if !due.is_empty() {
            last_action = now;
        }
        if todo.is_empty() && now >= context.last_logged().max(last_action) + quiet {
            return now;
        }

        // Watch the road light and the boat signal.
        match bridge.seen.recv_timeout(POLL) {
            Ok(Seen::RoadLight(light)) => {
                road_green = light == Light::Green;
                if road_green {
                    let now = context.now();
                    todo.extend(at_red.drain(..).map(|c| (now + scenario.car_reach, Action::CarEnters(c))));
                }
            }
            Ok(Seen::BoatSignal(light)) => {
                signal_green = light == Light::Green;
                if signal_green {
                    greens += 1;
                    if let Some(&first) = approach.first() {
                        todo.push((context.now() + scenario.boat_enter, Action::BoatPasses(first, greens)));
                    }
                }
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return context.now(),
        }
    }
}

/// The example of TEST.md, section 3.1, with every item and parameter.
#[test]
fn reads_every_item_of_a_scenario_file() {
    let text = "car_reach = 2500   # a comment\n\
                car_cross = 40000\n\
                boat_enter = 19000\n\
                boat_reach = 3000\n\
                boat_pass = 12000\n\
                barrier_travel = 500\n\
                span_travel = 16000\n\
                \n\
                # a whole-line comment\n\
                car 1 at 0\n\
                boat 1 at 10000\n\
                boat 2 at 30000 turns back at 40000\n";
    let scenario = Scenario::parse(text).expect("a valid scenario");
    assert_eq!(scenario.cars, vec![Car { at: 0 }]);
    assert_eq!(
        scenario.boats,
        vec![Boat { at: 10_000, turns_back: None }, Boat { at: 30_000, turns_back: Some(40_000) }]
    );
    assert_eq!(
        (scenario.car_reach, scenario.car_cross, scenario.boat_enter, scenario.boat_reach, scenario.boat_pass),
        (2_500, 40_000, 19_000, 3_000, 12_000)
    );
    assert_eq!((scenario.barrier_travel, scenario.span_travel), (500, 16_000));
}

/// Unknown items are an error, with the line.
#[test]
fn rejects_an_unknown_item() {
    let error = Scenario::parse("car 1 at 0\nstuck = barriers 1\n").expect_err("an unknown item");
    assert!(error.starts_with("line 2:"), "{error}");
    assert!(Scenario::parse("boat 1 at 5000 turns back at 1000").is_err(), "turns back before it arrives");
}

/// Missing parameters take the defaults of TEST.md, section 3.4.
#[test]
fn takes_the_default_times() {
    let scenario = Scenario::parse("boat 1 at 0").expect("a valid scenario");
    assert_eq!(
        (scenario.car_reach, scenario.car_cross, scenario.boat_enter, scenario.boat_reach, scenario.boat_pass),
        (0, 5_000, 5_000, 0, 10_000)
    );
    assert_eq!((scenario.barrier_travel, scenario.span_travel), (4_000, 15_000));
}
