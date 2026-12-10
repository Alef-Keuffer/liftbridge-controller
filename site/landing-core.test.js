// Tests of the landing page's pure part: the summary table's rows (Site for grading, Q23) and
// the guided path's headline facts (Q9). Run with `node --test 'site/*.test.js'`.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { summaryRows, headlineFacts, coverageLine } = require("./landing-core.js");

const ADA = {
  name: "ada", dir: "", date: "2026-12-10",
  command: { text: "alr test", exit: 0, checks: ["GNAT warnings as errors", "proves every SPARK unit", "scenariocheck"] },
  scenarios: { total: 21, tracecheck: 21, safetycheck: 21, passed: 21 }, runs: 30,
  decision_lines: { total: 900, files: [
    ["ada/src/system/road_controller.ads", 150], ["ada/src/system/road_controller.adb", 140],
    ["ada/src/system/river_controller.ads", 160], ["ada/src/system/river_controller.adb", 150],
    ["ada/src/system/span_controller.ads", 140], ["ada/src/system/span_controller.adb", 160]] },
  tags: { implements: 80, verifies: 40, kinds: { ada: 80, proof: 25, aunit: 15 } },
};
const JAVA = {
  name: "java", dir: "java/", date: "2026-12-10",
  command: { text: "mvn verify", exit: 0, checks: ["JUnit 5", "SpotBugs", "scenariocheck"] },
  scenarios: { total: 21, tracecheck: 21, safetycheck: 21, passed: 21 }, runs: 30,
  decision_lines: { total: 500, files: [["java/src/main/java/liftbridge/RoadController.java", 150],
    ["java/src/main/java/liftbridge/RiverController.java", 170], ["java/src/main/java/liftbridge/SpanController.java", 180]] },
  tags: { implements: 60, verifies: 50, kinds: { java: 60, junit: 50 } },
};
const RUST = {
  name: "rust", dir: "rust/", date: "2026-12-09",
  command: { text: "cargo test && cargo clippy --all-targets -- -D warnings", exit: 1, checks: ["every test", "Clippy --all-targets -- -D warnings", "scenariocheck"] },
  scenarios: { total: 21, tracecheck: 20, safetycheck: 21, passed: 20 }, runs: 30,
  decision_lines: { total: 450, files: [["rust/src/road_controller.rs", 140], ["rust/src/river_controller.rs", 150], ["rust/src/span_controller.rs", 160]] },
  tags: { implements: 70, verifies: 45, kinds: { rust: 70, rust_test: 45 } },
};
const SUMMARY = { sha: "f9806faefd845bb3e186c3c0498b7cd0cdf1e3c9", date: "2026-12-10", implementations: [ADA, JAVA, RUST] };

// Verifies: Site for grading, Q23: one row per language, every column, from the capture.
test("each language gets a row with its command, checks, verdict counts, decision lines and tags", () => {
  const [ada, java, rust] = summaryRows(SUMMARY);
  assert.deepEqual(java, {
    language: "Java", folder: "java/", command: "mvn verify", exit: 0, checks: ["JUnit 5", "SpotBugs", "scenariocheck"],
    tracecheck: "21 of 21", safetycheck: "21 of 21", passed: true,
    decisionLines: 500, decisionParts: [], implements: 60, verifies: 50,
  });
  assert.equal(ada.language, "Ada/SPARK");
  assert.equal(ada.folder, "ada/");
  assert.deepEqual([rust.language, rust.exit, rust.tracecheck, rust.safetycheck, rust.passed], ["Rust", 1, "20 of 21", "21 of 21", false]);
});

// Verifies: Site for grading, Q23: Ada's count covers its .ads specs, where its SPARK
// contracts are, so the row splits it from its bodies and does not mislead.
test("Ada's decision lines are split into bodies and specs with their SPARK contracts", () => {
  const [ada] = summaryRows(SUMMARY);
  assert.equal(ada.decisionLines, 900);
  assert.deepEqual(ada.decisionParts, [
    { label: "bodies (.adb)", lines: 450 },
    { label: "specs with SPARK contracts (.ads)", lines: 450 },
  ]);
});

// Verifies: Site for grading, Q23: with no capture, the table has no row to draw.
test("no capture, no rows", () => {
  assert.deepEqual(summaryRows(null), []);
  assert.deepEqual(summaryRows({ implementations: [] }), []);
});

const IDS = {
  base: "https://github.com/o/r/blob/f9806fa/",
  ids: { J1: {}, J2: {}, A1: {}, AS1: {}, E1: {}, E2: {}, P1: {}, P2: {}, P3: {}, T1: {}, T2: {}, T3: {}, S1: {} },
  lines: { T1: [["s1_main", "s1_main.actual.txt", 1]], T2: [["s1_main", "s1_main.actual.txt", 2]], P1: [["s1_main", "s1_main.actual.txt", 2]] },
};
const INDEX = { sha: SUMMARY.sha, scenarios: [{ name: "s1_main", runs: 1, passed: true }, { name: "s2_give_up", runs: 1, passed: true }] };
const MODEL = { passed: true, distinct: 3442, invariants: new Array(14).fill({}), properties: new Array(4).fill({}) };
const S1 = { runs: [{ lines: [[45, "In(Road, SpanOccupied)"], [5158, "In(Road, SpanClear)"], [71000, "Out(River, Signal(Red))"]] }] };

// Verifies: Site for grading, Q9: each of the seven stops has one headline fact, read from
// the capture.
test("each stop's headline fact is read from the capture", () => {
  const facts = headlineFacts({ summary: SUMMARY, ids: IDS, index: INDEX, model: MODEL, s1: S1 });
  assert.deepEqual(facts, {
    problem: "S1, the main opening, is 3 logged messages over 71.0 s in the captured Ada/SPARK run.",
    requirements: "2 journeys, 1 alternative and 2 exception flows, and 3 temporal properties.",
    design: "3 numbered transitions, decided in 900 lines of Ada/SPARK, 500 of Java and 450 of Rust.",
    tests: "2 scenarios. Transitions: 2 of 3 exercised by a scenario line.",
    solution: "Scenarios passing tracecheck and safetycheck: Ada/SPARK 21 of 21, Java 21 of 21, Rust 20 of 21.",
    verification: "TLC: 14 invariants and 4 properties hold over 3,442 distinct states. SPARK: 25 proof tags in Ada/SPARK.",
    process: "Every run captured at commit f9806fa on 10 Dec 2026.",
  });
});

// Verifies: Site for grading, Q9: a stop whose data is missing says so, not a stale number.
test("a fact whose data is not captured says so", () => {
  const facts = headlineFacts({});
  assert.equal(Object.keys(facts).length, 7);
  for (const fact of Object.values(facts)) assert.equal(fact, "Not captured yet.");
});

// Verifies: Site for grading, Q9: the opening stop names the language whose run it counts:
// the one the scenario file names, or, in a capture from before files named it, the one
// whose runs are in runs/ itself (summary.json's folder ""). Never Ada by assumption.
test("the problem stop names the language of the S1 run it counts", () => {
  const java = { ...S1, implementation: "java" };
  assert.match(headlineFacts({ summary: SUMMARY, s1: java }).problem, /in the captured Java run\.$/);
  const rootIsJava = { ...SUMMARY, implementations: [{ ...JAVA, dir: "" }, { ...ADA, dir: "ada/" }] };
  assert.match(headlineFacts({ summary: rootIsJava, s1: S1 }).problem, /in the captured Java run\.$/);
  assert.equal(headlineFacts({ s1: S1 }).problem, "Not captured yet.");
});

// Verifies: Site for grading, Q10: one sentence for a kind's coverage, on the Tests stop and
// in the coverage list alike.
test("a kind's coverage reads as exercised of total", () => {
  assert.equal(coverageLine({ kind: "T", label: "Transitions", exercised: 34, total: 35 }),
    "Transitions: 34 of 35 exercised by a scenario line");
});

// Verifies: Site for grading, Q9, Q10: on the committed capture, the Requirements stop counts
// SPEC.md's 12 temporal properties (P1 to P14, with P7 and P10 withdrawn), and the Tests stop's
// scenarios are TEST.md's scenario ids (S1 to S21, with S4 and S6 withdrawn).
test("the committed capture counts no withdrawn id", (t) => {
  const runs = path.join(__dirname, "runs");
  if (!fs.existsSync(path.join(runs, "ids.json")) || !fs.existsSync(path.join(runs, "index.json"))) return t.skip("no capture");
  const read = (name) => JSON.parse(fs.readFileSync(path.join(runs, name + ".json"), "utf8"));
  const ids = read("ids"), index = read("index");
  const facts = headlineFacts({ ids, index });
  assert.match(facts.requirements, / 12 temporal properties\.$/);
  const scenarioIds = Object.keys(ids.ids).filter((id) => /^S\d+$/.test(id));
  assert.equal(index.scenarios.length, scenarioIds.length);
  assert.match(facts.tests, new RegExp("^" + scenarioIds.length + " scenarios\\. "));
});
