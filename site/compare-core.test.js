// Tests of the compare page's pure part (Site for grading, Q6, Q15).
// Run with `node --test 'site/*.test.js'`.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { alignRuns, implementations } = require("./compare-core.js");

// A captured run as capture.py writes it: [ms, line] pairs and, for each, the expected
// line it matched (a `...` gap's entry for the lines in that gap, null if none matched).
const at = (line) => ({ line, narration: "", label: null, bounds: [], gap: false });
const gap = (line) => ({ line, narration: "", label: null, bounds: [], gap: true });
const run = (pairs) => ({ file: "s.actual.txt", lines: pairs.map(([ms, text]) => [ms, text]), expected: pairs.map(([, , e]) => e) });
const texts = (rows) => rows.map((r) => r.cells.map((c) => (c ? c.text : null)));

// Verifies: the three logs line up by the expected line each log line matched, a gap's
// lines stacked and unrelated, a run that matched nothing set apart (Site for grading, Q6/Q15).
test("lines that matched the same expected line share one row", () => {
  const ada = run([[10, "In(Road, SpanOccupied)", at(9)], [20, "In(Road, SpanClear)", at(10)]]);
  const java = run([[11, "In(Road, SpanOccupied)", at(9)], [22, "In(Road, SpanClear)", at(10)]]);
  const rust = run([[12, "In(Road, SpanOccupied)", at(9)], [21, "In(Road, SpanClear)", at(10)]]);
  const { rows } = alignRuns([ada, java, rust]);
  assert.deepEqual(rows.map((r) => r.line), [9, 10]);
  assert.deepEqual(texts(rows), [
    ["In(Road, SpanOccupied)", "In(Road, SpanOccupied)", "In(Road, SpanOccupied)"],
    ["In(Road, SpanClear)", "In(Road, SpanClear)", "In(Road, SpanClear)"],
  ]);
  assert.deepEqual(rows[1].cells.map((c) => c.ms), [20, 22, 21]);
});

test("a row carries its expected line's narration and label, from whichever run matched it", () => {
  const named = { line: 11, narration: "T9: boat 1 at the approach", label: "t1", bounds: [], gap: false };
  const java = run([[10060, "In(River, ApproachOccupied)", named]]);
  const { rows } = alignRuns([null, java, null]);
  assert.deepEqual([rows[0].narration, rows[0].label], ["T9: boat 1 at the approach", "t1"]);
});

test("the lines in one gap stack in rows of their own, as many as the longest column has", () => {
  const ada = run([[10, "In(Road, SpanOccupied)", gap(9)], [12, "In(Road, SpanClear)", gap(9)], [30, "In(River, ApproachOccupied)", at(10)]]);
  const java = run([[30, "In(River, ApproachOccupied)", at(10)]]);
  const rust = run([[11, "In(Road, SpanOccupied)", gap(9)], [31, "In(River, ApproachOccupied)", at(10)]]);
  const { rows } = alignRuns([ada, java, rust]);
  assert.deepEqual(rows.map((r) => [r.line, r.gap]), [[9, true], [9, true], [10, false]]);
  assert.deepEqual(texts(rows), [
    ["In(Road, SpanOccupied)", null, "In(Road, SpanOccupied)"],
    ["In(Road, SpanClear)", null, null],
    ["In(River, ApproachOccupied)", "In(River, ApproachOccupied)", "In(River, ApproachOccupied)"],
  ]);
  assert.deepEqual(rows.map((r) => r.first), [true, false, true]);
});

test("a run that matched no expected line is set apart, unaligned, and a missing run leaves its cells empty", () => {
  const ada = run([[10, "In(Road, SpanOccupied)", at(9)]]);
  const java = run([[10, "In(Road, SpanOccupied)", null], [15, "Out(Road, Light(Red))", null]]);
  const { rows, unaligned } = alignRuns([ada, java, null]);
  assert.deepEqual(texts(rows), [["In(Road, SpanOccupied)", null, null]]);
  assert.deepEqual(unaligned, [[], [{ ms: 10, text: "In(Road, SpanOccupied)" }, { ms: 15, text: "Out(Road, Light(Red))" }], []]);
});

// Verifies: a column per language, its runs read from the folder the capture lists for
// it, and empty when the capture has none (Site for grading, Q6/Q15).
test("the three implementations take their folders from summary.json, or the capture's own when it has none", () => {
  const summary = { implementations: [{ name: "ada", dir: "" }, { name: "java", dir: "java/" }, { name: "rust", dir: "rust/" }] };
  assert.deepEqual(implementations(summary).map((i) => [i.name, i.dir]), [["ada", ""], ["java", "java/"], ["rust", "rust/"]]);
  assert.deepEqual(implementations(null).map((i) => [i.name, i.dir]), [["ada", ""], ["java", "java/"], ["rust", "rust/"]]);
  assert.deepEqual(implementations({ implementations: [{ name: "ada", dir: "" }] }).map((i) => [i.name, i.dir]),
    [["ada", ""], ["java", null], ["rust", null]]);
  assert.deepEqual(implementations(null).map((i) => i.title), ["Ada/SPARK", "Java", "Rust"]);
});

// Verifies: each column's header says the run's captured verdicts and, for an `or`
// scenario, which alternative of the expected log it matched (Site for grading, Q6/Q15).
const { columnVerdict } = require("./compare-core.js");

const verdicts = (matched, violations) => ({ tracecheck: { matched, problems: [] }, safetycheck: violations });

test("a run that passes both checks passes, naming its alternative when the expected log has several", () => {
  assert.deepEqual(columnVerdict(verdicts(1, []), 1), { pass: true, text: "passes" });
  assert.deepEqual(columnVerdict(verdicts(4, []), 4), { pass: true, text: "passes · alternative 4 of 4" });
});

test("a run that fails says which check it fails", () => {
  assert.deepEqual(columnVerdict(verdicts(0, []), 4), { pass: false, text: "fails tracecheck" });
  assert.deepEqual(columnVerdict(verdicts(2, ["P1 violated at line 7"]), 4), { pass: false, text: "fails safetycheck · alternative 2 of 4" });
  assert.deepEqual(columnVerdict(verdicts(null, ["P1 violated at line 7"]), 1), { pass: false, text: "fails tracecheck and safetycheck" });
});

test("a run with no tracecheck verdict is judged by safetycheck alone", () => {
  assert.deepEqual(columnVerdict({ safetycheck: [] }, 4), { pass: true, text: "passes safetycheck" });
  assert.deepEqual(columnVerdict({ safetycheck: ["P1 violated at line 7"] }, 4), { pass: false, text: "fails safetycheck" });
});

// Verifies: runs of an `or` scenario that matched different alternatives share no row,
// and the page says why instead of lining them up (Site for grading, Q6/Q15).
const { alternativesNote } = require("./compare-core.js");

test("columns that matched different alternatives are named with theirs, and why their rows differ is said", () => {
  const columns = [{ title: "Ada/SPARK", run: verdicts(4, []) }, { title: "Java", run: null }, { title: "Rust", run: verdicts(2, []) }];
  assert.equal(alternativesNote(columns),
    "The runs matched different alternatives of the expected log (Ada/SPARK alternative 4, Rust alternative 2). " +
    "Each alternative has its own lines, so a row lines up only the runs that matched the same alternative.");
});

test("columns that matched one alternative, or none, need no note", () => {
  assert.equal(alternativesNote([{ title: "Ada/SPARK", run: verdicts(2, []) }, { title: "Java", run: verdicts(2, []) }, { title: "Rust", run: null }]), null);
  assert.equal(alternativesNote([{ title: "Ada/SPARK", run: verdicts(2, []) }, { title: "Java", run: verdicts(0, []) }, { title: "Rust", run: { safetycheck: [] } }]), null);
});
