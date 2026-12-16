"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { matching, evidence, simulationHref, stepLabel, field, withField } = require("./trace-core.js");

const index = JSON.parse(fs.readFileSync(path.join(__dirname, "../site/runs/ids.json"), "utf8"));
const ids = ["J1", "A1", "AS1", "AS2", "P1", "T3", "T30", "T31", "T5", "T6"];

test("an empty search shows every id", () => {
  assert.deepEqual(matching("", ids), ids);
  assert.deepEqual(matching("  ", ids), ids);
});

test("a whole id shows that id alone, though longer ids start with it", () => {
  assert.deepEqual(matching("t3", ids), ["T3"]);
});

test("several ids, in any case and separated by spaces or commas, show each of them", () => {
  assert.deepEqual(matching("p1, T5 t6", ids), ["P1", "T5", "T6"]);
});

test("a kind's letters show the ids of that kind only", () => {
  assert.deepEqual(matching("A", ids), ["A1"]);
  assert.deepEqual(matching("as", ids), ["AS1", "AS2"]);
});

test("a partial number shows the ids that start with it", () => {
  assert.deepEqual(matching("T3 Q", ["T30", "T31", "P1"]), ["T30", "T31"]);
});

test("a search that names no id shows none, inventing nothing", () => {
  assert.deepEqual(matching("T99", ids), []);
  assert.deepEqual(matching("Q1", ids), []);
});

// Verifies: P1, T5
test("an id's evidence keeps every location, grouped by language, precise before unit-level", () => {
  const e = evidence(index, "T5");
  assert.deepEqual(e.groups.map((g) => g.language), ["SPEC.md", "TLA+", "Ada", "Java", "Rust"]);
  const ada = e.groups.find((g) => g.language === "Ada");
  assert.deepEqual(ada.kinds.map((k) => k.label), ["Ada", "SPARK proof", "AUnit"]);
  assert.deepEqual(ada.kinds[0].locations, [
    ["ada/src/system/road_controller.adb", 92, "precise"],
    ["ada/src/system/road_controller.adb", 3, "unit"],
    ["ada/src/system/road_controller.ads", 114, "unit"],
  ]);
  const cited = e.groups.flatMap((g) => g.kinds.flatMap((k) => k.locations)).length;
  assert.equal(cited, Object.values(index.ids.T5).flat().length);
  assert.deepEqual(e.lines, index.lines.T5);
});

test("a language with no location for the id is kept, with no kinds", () => {
  const e = evidence(index, "X1");
  assert.deepEqual(e.groups.map((g) => [g.language, g.kinds.length]),
    [["SPEC.md", 1], ["TLA+", 0], ["Ada", 0], ["Java", 0], ["Rust", 0]]);
  assert.deepEqual(e.lines, []);
});

test("an id with no captured line names what verifies it instead", () => {
  const gap = Object.keys(index.ids).find((id) => !(index.lines[id] || []).length && (index.ids[id].aunit || []).length);
  const e = evidence(index, gap);
  assert.deepEqual(e.lines, []);
  assert.ok(e.verifiedBy.some(([label]) => label === "AUnit"), gap);
});

test("a step opens Simulation at that run and line, in the player's bookmark form", () => {
  assert.equal(simulationHref("s5_car_stays", "s5_car_stays.actual.txt", 8), "../simulation/index.html?run=s5_car_stays#step=8");
  assert.equal(simulationHref("s3_give_up_race", "s3_give_up_race.run8.actual.txt", 5),
    "../simulation/index.html?run=s3_give_up_race&log=run8#step=5");
});

test("a step is labelled by its scenario id, its run when repeated, and its line", () => {
  assert.equal(stepLabel("s5_car_stays", "s5_car_stays.actual.txt", 8), "S5 line 8");
  assert.equal(stepLabel("s3_give_up_race", "s3_give_up_race.run8.actual.txt", 5), "S3 run8 line 5");
});

test("the search and the return point live in the hash beside the inspector's tabs", () => {
  const hash = "src=SPEC.md:350:r;T5:1:s&tab=1";
  const searched = withField(hash, "q", "P1, T5");
  assert.equal(searched, "src=SPEC.md:350:r;T5:1:s&tab=1&q=P1%2C%20T5");
  assert.equal(field(searched, "q"), "P1, T5");
  assert.equal(field(searched, "src"), "SPEC.md:350:r;T5:1:s");
  assert.equal(withField(withField(searched, "at", "T5.0"), "q", ""), "src=SPEC.md:350:r;T5:1:s&tab=1&at=T5.0");
  assert.equal(field("q=%E0", "q"), null);
  assert.equal(field("", "q"), null);
});
