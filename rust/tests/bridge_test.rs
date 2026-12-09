//! The system test: the whole bridge on real threads, 20 times faster than
//! real time. It runs every scenario file in `../scenarios/`, a few runs at a
//! time, and writes each run's actual log; then, in the same test so that it
//! comes last, the shared Python step `scenariocheck` judges them with
//! tracecheck and safetycheck (TEST.md, section 3.2; ADR-0008). There is no
//! safety check in Rust. The tools need Python 3.8 or later: `python3`, or the
//! program named by the environment variable `PYTHON`.

mod scenario_runner; // the test driver: a scenario, and running it (tests/scenario_runner/)

use std::path::Path;
use std::process::Command;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::{env, fs, thread};

/// Simulated milliseconds per real millisecond: 20, the safe upper bound of
/// TEST.md, section 3.4 (25 ms real-time `SLACK`, 50 ms real-time barrier
/// margin), as the Ada test driver runs.
const SPEED: u64 = 20;

/// How many runs go at a time. Each run is its own bridge, with its own
/// queues, threads and run context, so runs share nothing; their threads
/// mostly wait on their inboxes. Four, the CI runner's processors, as the Ada
/// test driver runs: more would delay each other's threads.
const RUNS_AT_A_TIME: usize = 4;

/// The scenarios, and the checking step, shared with the other
/// implementations, one level up. (Cargo runs tests from the package folder.)
const SCENARIOS: &str = "../scenarios";
const SCENARIOCHECK: &str = "../scenariocheck/scenariocheck.py";

/// Where the actual logs of the judged scenarios go, in the build folder.
const ACTUAL_DIR: &str = "target/scenarios";
/// Where the actual logs of the pending scenarios go: they run, but are not
/// judged yet.
const PENDING_DIR: &str = "target/scenarios-pending";
/// Where the expected logs of the judged scenarios are copied for scenariocheck.
const JUDGED_DIR: &str = "target/scenarios-judged";
/// Where scenariocheck's report is written, as well as printed: `cargo test`
/// shows a passing test's output only with `--show-output`, so CI prints it.
const REPORT: &str = "target/scenariocheck.txt";

/// The scenarios this implementation does not pass yet. Each controller ticket
/// removes the scenarios it makes pass, so `main` stays green; when it is
/// empty, every scenario is judged. `ALL_SCENARIOS=1 cargo test` judges them
/// all whatever this list says.
const PENDING: &[&str] = &[];

/// How many runs a scenario gets: 10 if its expected log has alternatives
/// (an `or` line), otherwise 1 (TEST.md, section 3.3).
const RACE_RUNS: usize = 10;

/// Empties a build folder, so that no log from an earlier run is judged (an
/// actual log with no expected log fails scenariocheck).
fn fresh(dir: &str) {
    if Path::new(dir).exists() {
        fs::remove_dir_all(dir).unwrap_or_else(|e| panic!("{dir}: {e}"));
    }
    fs::create_dir_all(dir).unwrap_or_else(|e| panic!("{dir}: {e}"));
}

/// Writes one actual log in tracecheck's format: one message per line, with
/// its time in the bridge's time as a comment. A message between two
/// controllers is logged twice, when sent and when received; the actual log
/// keeps it once, as sent (SPEC.md, section 3.1).
fn write_actual(path: &str, name: &str, run: &scenario_runner::Run) {
    let mut text = format!(
        "# Actual log of {name}: one line per message, with its time (in the bridge's time).\n# Never copy it into an expected log.\n"
    );
    for (t, entry) in &run.trace {
        if !entry.is_received_copy() {
            text.push_str(&format!("{:<40}# {t} ms\n", entry.to_string()));
        }
    }
    fs::write(path, text).unwrap_or_else(|e| panic!("{path}: {e}"));
}

/// One run of one scenario: which scenario, which run, and where its actual
/// log goes.
struct Job<'a> {
    name: &'a str,
    scenario: &'a scenario_runner::Scenario,
    file: String,
    dir: &'static str,
}

impl Job<'_> {
    /// Where its actual log goes, from `rust/`.
    fn path(&self) -> String {
        format!("{}/{}", self.dir, self.file)
    }
}

/// Runs every job, `RUNS_AT_A_TIME` at a time, and writes each actual log.
/// Returns the runs that reached `RUN_LIMIT`, in the jobs' order.
fn run_all(jobs: &[Job]) -> Vec<String> {
    let next = AtomicUsize::new(0);
    let mut limits: Vec<(usize, String)> = thread::scope(|s| {
        let workers: Vec<_> = (0..RUNS_AT_A_TIME)
            .map(|_| {
                s.spawn(|| {
                    let mut limits = vec![];
                    loop {
                        let i = next.fetch_add(1, Ordering::Relaxed);
                        let Some(job) = jobs.get(i) else { return limits };
                        let run = scenario_runner::run(job.scenario, SPEED);
                        write_actual(&job.path(), job.name, &run);
                        if run.limit_reached {
                            limits.push((i, format!("{}: reached RUN_LIMIT (log in rust/{})", job.file, job.path())));
                        }
                    }
                })
            })
            .collect();
        workers.into_iter().flat_map(|w| w.join().unwrap_or_else(|e| std::panic::resume_unwind(e))).collect()
    });
    limits.sort();
    limits.into_iter().map(|(_, failure)| failure).collect()
}

/// Every scenario in `scenarios/`, and any file added there. A scenario file
/// that cannot be read fails at once; the runs go `RUNS_AT_A_TIME` at a time;
/// a run that reaches `RUN_LIMIT` fails. Then scenariocheck judges every
/// scenario that is not pending, as the last step of the test.
// Scenario: S1, S2, S3, S5, S7, S8, S9, S10, S11, S12, S13, S14, S15, S16, S17, S18, S19, S20, S21
#[test]
fn every_scenario_file() {
    let judge_all = env::var("ALL_SCENARIOS").is_ok_and(|v| v == "1");
    let mut names: Vec<String> = fs::read_dir(SCENARIOS)
        .expect("the scenarios folder")
        .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
        .filter_map(|file| Some(file.strip_suffix(".txt")?.to_string()))
        .filter(|name| !name.ends_with(".expected"))
        .collect();
    names.sort();
    for pending in PENDING {
        assert!(names.iter().any(|n| n == pending), "PENDING names {pending}, which is not in {SCENARIOS}");
    }
    for dir in [ACTUAL_DIR, PENDING_DIR, JUDGED_DIR] {
        fresh(dir);
    }
    if Path::new(REPORT).exists() {
        fs::remove_file(REPORT).unwrap_or_else(|e| panic!("{REPORT}: {e}"));
    }

    let scenarios: Vec<scenario_runner::Scenario> = names
        .iter()
        .map(|name| {
            let text = fs::read_to_string(format!("{SCENARIOS}/{name}.txt")).expect("a readable file");
            scenario_runner::Scenario::parse(&text).unwrap_or_else(|e| panic!("{name}.txt: {e}"))
        })
        .collect();

    let mut jobs = vec![];
    let mut judged = 0;
    for (name, scenario) in names.iter().zip(&scenarios) {
        let expected = format!("{SCENARIOS}/{name}.expected.txt");
        let alternatives = fs::read_to_string(&expected)
            .map(|log| log.lines().filter(|l| l.split('#').next().unwrap_or_default().trim() == "or").count())
            .unwrap_or(0);
        let runs = if alternatives > 0 { RACE_RUNS } else { 1 };
        let pending = !judge_all && PENDING.contains(&name.as_str());
        let dir = if pending { PENDING_DIR } else { ACTUAL_DIR };
        for k in 1..=runs {
            let file = if runs > 1 { format!("{name}.run{k}.actual.txt") } else { format!("{name}.actual.txt") };
            jobs.push(Job { name, scenario, file, dir });
        }
        if !pending && Path::new(&expected).exists() {
            fs::copy(&expected, format!("{JUDGED_DIR}/{name}.expected.txt")).unwrap_or_else(|e| panic!("{expected}: {e}"));
            judged += 1;
        }
        println!("{name}: {runs} run(s){}", if pending { ", pending" } else { "" });
    }
    let mut failures = run_all(&jobs);

    if judged > 0 || names.iter().any(|n| !PENDING.contains(&n.as_str())) {
        let python = env::var("PYTHON").unwrap_or_else(|_| "python3".to_string());
        let out = Command::new(&python)
            .args(["-I", SCENARIOCHECK, JUDGED_DIR, ACTUAL_DIR])
            .output()
            .unwrap_or_else(|e| panic!("cannot run {python} {SCENARIOCHECK} ({e}): install Python 3.8 or later, or set PYTHON"));
        let report = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
        println!("{report}");
        fs::write(REPORT, &report).unwrap_or_else(|e| panic!("{REPORT}: {e}"));
        if !out.status.success() {
            failures.push(format!("scenariocheck failed on rust/{ACTUAL_DIR}:\n{report}"));
        }
    } else {
        println!("every scenario is pending: scenariocheck not run");
    }
    assert!(failures.is_empty(), "{}", failures.join("\n\n"));
}
