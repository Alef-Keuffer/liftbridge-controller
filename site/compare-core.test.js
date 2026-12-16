"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { alignRuns } = require("./compare-core.js");

const at = (line) => ({ line, narration: "", label: null, bounds: [], gap: false });
const gap = (line) => ({ line, narration: "", label: null, bounds: [], gap: true });
const run = (pairs) => ({ file: "s.actual.txt", lines: pairs.map(([ms, text]) => [ms, text]), expected: pairs.map(([, , e]) => e) });
const texts = (rows) => rows.map((r) => r.cells.map((c) => (c ? c.text : null)));

// Site for grading, Q6, Q15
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
  assert.deepEqual(unaligned, [[], [{ ms: 10, text: "In(Road, SpanOccupied)", step: 1 }, { ms: 15, text: "Out(Road, Light(Red))", step: 2 }], []]);
});

// Site for grading, Q6, Q15
const { alternativesNote } = require("./compare-core.js");

const verdicts = (matched, violations) => ({ tracecheck: { matched, problems: [] }, safetycheck: violations });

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

// Grader experience, Q47a
test("each line keeps its step in its run, so a cell can open the player at it", () => {
  const ada = run([[10, "In(Road, SpanOccupied)", at(9)], [20, "In(Road, SpanClear)", at(10)]]);
  const java = run([[11, "Out(Road, Light(Red))", null], [22, "In(Road, SpanClear)", at(10)]]);
  const { rows, unaligned } = alignRuns([ada, java, null]);
  assert.deepEqual(rows.map((r) => r.cells.map((c) => (c ? c.step : null))), [[1, null, null], [2, 2, null]]);
  assert.equal(unaligned[1][0].step, 1);
});

// Grader experience, Q24
test("a row differs where the captured runs logged different lines or only some logged one", () => {
  const ada = run([[10, "In(Road, SpanOccupied)", at(9)], [20, "In(Road, SpanClear)", at(10)], [30, "Out(Span, Revoke)", at(11)]]);
  const java = run([[11, "In(Road, SpanOccupied)", at(9)], [22, "In(Road, SpanStuck)", at(10)]]);
  const { rows } = alignRuns([ada, java, null]);
  assert.deepEqual(rows.map((r) => r.differs), [false, true, true]);
});

test("lines in a gap are unrelated across runs, so a gap row never differs", () => {
  const ada = run([[10, "In(Road, SpanOccupied)", gap(9)], [12, "In(Road, SpanClear)", gap(9)]]);
  const java = run([[11, "Out(Road, Light(Red))", gap(9)]]);
  const { rows } = alignRuns([ada, java, null]);
  assert.deepEqual(rows.map((r) => r.differs), [false, false]);
});
