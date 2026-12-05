//! System tests: the whole bridge on real threads, 10 times faster than real
//! time. Each scenario file in `../scenarios/` is run, and its log, written
//! to `target/scenarios/<name>.actual.txt`, is compared with its expected log
//! by the provided tool, `tracecheck` (in order and within the time bounds
//! it gives). The tool needs Python 3.8 or later: `python3`, or the program
//! named by the environment variable `PYTHON`.

mod scenario_runner; // the test driver: a scenario, and running it (tests/scenario_runner/)

use liftbridge_rust::run_context::Run;
use std::process::Command;
use std::{env, fs};

/// Simulated milliseconds per real millisecond.
const SPEED: u64 = 10;

/// Where the actual logs go: in the build folder, so that they are not
/// committed, and the implementations do not overwrite each other's.
const ACTUAL_DIR: &str = "target/scenarios";

/// The scenarios, and the tool, shared with the other implementations, one
/// level up. (Cargo runs tests from the package folder. Not
/// env!("CARGO_MANIFEST_DIR"): that is fixed at compile time, and goes stale
/// when the folder is moved.)
const SCENARIOS: &str = "../scenarios";
const TRACECHECK: &str = "../tracecheck/tracecheck.py";

/// Writes `target/scenarios/<name>.actual.txt`, the format `tracecheck`
/// reads: one message per line, with its time as a comment. A message
/// between two controllers is logged twice, when sent and when received;
/// the actual log keeps it once, as sent (SPEC.md, section 3.1).
fn write_actual(name: &str, log: &Run) -> String {
    let path = format!("{ACTUAL_DIR}/{name}.actual.txt");
    let mut text = format!(
        "# Actual log of {name}: one line per message, with its time (in the bridge's time).\n# Never copy it into an expected log.\n"
    );
    for (t, entry) in &log.trace {
        if !entry.is_received_copy() {
            text.push_str(&format!("{:<36}# {t} ms\n", entry.to_string()));
        }
    }
    fs::create_dir_all(ACTUAL_DIR).and_then(|()| fs::write(&path, text)).unwrap_or_else(|e| panic!("{path}: {e}"));
    path
}

/// Runs `tracecheck` on one expected log and one actual log: `Ok` if they
/// match, or the tool's report.
fn tracecheck(expected: &str, actual: &str) -> Result<(), String> {
    let python = env::var("PYTHON").unwrap_or_else(|_| "python3".to_string());
    let out = Command::new(&python)
        .args(["-I", TRACECHECK, expected, actual])
        .output()
        .unwrap_or_else(|e| panic!("cannot run {python} {TRACECHECK} ({e}): install Python 3.8 or later, or set PYTHON"));
    let report = String::from_utf8_lossy(&out.stdout).to_string();
    match out.status.code() {
        Some(0) => Ok(()),
        Some(1) => Err(report),
        _ => panic!("tracecheck could not read {expected}:\n{report}{}", String::from_utf8_lossy(&out.stderr)),
    }
}

/// Every scenario in `scenarios/`, and any file added there, once each (repeated
/// runs of scenarios with alternatives come with issue #30). A
/// scenario file that cannot be read fails at once; the others run one
/// after the other (many runs at once would delay each other's threads),
/// and every failure is reported at the end, with where its actual log is.
// Scenario: S1, S2, S3, S4, S5, S6, S7, S8, S9, S10, S11
// Verifies: J1, J2, A1, A2, A3, E1, P1, P2, P4 to P10, through each expected log (its own Verifies: line).
// P1 to P3, P7, P9 and P10 over each whole log come with issue #27.
#[test]
fn every_scenario_file() {
    let mut names: Vec<String> = fs::read_dir(SCENARIOS)
        .expect("the scenarios folder")
        .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
        .filter_map(|file| Some(file.strip_suffix(".txt")?.to_string()))
        .filter(|name| !name.ends_with(".expected"))
        .collect();
    names.sort();

    let mut failures = vec![];
    for name in &names {
        let text = fs::read_to_string(format!("{SCENARIOS}/{name}.txt")).expect("a readable file");
        let scenario = scenario_runner::Scenario::parse(&text).unwrap_or_else(|e| panic!("{name}.txt: {e}"));
        let expected = format!("{SCENARIOS}/{name}.expected.txt");
        let log = scenario_runner::run(&scenario, SPEED);
        let actual = write_actual(name, &log);
        // Every scenario has an expected log (TEST.md, section 3.1).
        let verdict = if fs::metadata(&expected).is_ok() { tracecheck(&expected, &actual) } else { Err(format!("no {name}.expected.txt")) };
        match verdict {
            Ok(()) => println!("{name}: passed"),
            Err(why) => {
                println!("{name}: failed");
                failures.push(format!("{name} (log in rust/{actual}):\n{why}"));
            }
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n\n"));
}
