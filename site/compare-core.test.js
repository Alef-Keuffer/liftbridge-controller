// Tests of the compare page's pure part (Site for grading, Q6, Q15).
// Run with `node --test 'site/*.test.js'`.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { alignRuns, playerHref, implementations } = require("./compare-core.js");

// A captured run as capture.py writes it: [ms, line] pairs and, for each, the expected
// line it matched (a `...` gap's entry for the lines in that gap, null if none matched).
const at = (line) => ({ line, narration: "", label: null, bounds: [], gap: false });
const gap = (line) => ({ line, narration: "", label: null, bounds: [], gap: true });
const run = (pairs) => ({ file: "s.actual.txt", lines: pairs.map(([ms, text]) => [ms, text]), expected: pairs.map(([, , e]) => e) });
const texts = (rows) => rows.map((r) => r.cells.map((c) => (c ? c.text : null)));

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

test("each column links to the player for its language: Ada with no impl=, the others with theirs", () => {
  assert.equal(playerHref("s1_main", "ada", "s1_main.actual.txt"), "player.html?run=s1_main");
  assert.equal(playerHref("s1_main", "java", "s1_main.actual.txt"), "player.html?run=s1_main&impl=java");
  assert.equal(playerHref("s3_give_up_race", "rust", "s3_give_up_race.run4.actual.txt"),
    "player.html?run=s3_give_up_race&impl=rust&log=run4");
});

test("the three implementations take their folders from summary.json, or the capture's own when it has none", () => {
  const summary = { implementations: [{ name: "ada", dir: "" }, { name: "java", dir: "java/" }, { name: "rust", dir: "rust/" }] };
  assert.deepEqual(implementations(summary).map((i) => [i.name, i.dir]), [["ada", ""], ["java", "java/"], ["rust", "rust/"]]);
  assert.deepEqual(implementations(null).map((i) => [i.name, i.dir]), [["ada", ""], ["java", "java/"], ["rust", "rust/"]]);
  assert.deepEqual(implementations({ implementations: [{ name: "ada", dir: "" }] }).map((i) => [i.name, i.dir]),
    [["ada", ""], ["java", null], ["rust", null]]);
  assert.deepEqual(implementations(null).map((i) => i.title), ["Ada/SPARK", "Java", "Rust"]);
});
