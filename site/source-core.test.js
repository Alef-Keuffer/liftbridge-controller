// Tests of the source panel's pure part (ADR-0015, source panel amendment;
// grilling record, Source panel Q6, Q21, Q22). Run with `node --test 'site/*.test.js'`.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { blocks, blockAt, segments, language } = require("./source-core.js");

const lines = (text) => text.split("\n");

test("blank lines bound the blocks", () => {
  const text = lines("a\nb\n\nc\n\n\nd\ne\nf");
  assert.deepEqual(blocks(text), [[1, 2], [4, 4], [7, 9]]);
});

test("a fence is one block, blank lines inside it included", () => {
  const text = lines("Intro\n\n```mermaid\nA --> B\n\nB --> C\n```\nafter\n\nend");
  assert.deepEqual(blocks(text), [[1, 1], [3, 8], [10, 10]]);
});

test("a fence opened with tildes closes only with tildes", () => {
  const text = lines("~~~\n```\n\nx\n~~~\n\ny");
  assert.deepEqual(blocks(text), [[1, 5], [7, 7]]);
});

test("an unclosed fence runs to the end of the file", () => {
  assert.deepEqual(blocks(lines("a\n\n```\nb\n\nc")), [[1, 1], [3, 6]]);
});

test("a line maps to the block that holds it", () => {
  const text = lines("a\nb\n\nc\n```\n\n```");
  assert.deepEqual(blockAt(text, 2), [1, 2]);
  assert.deepEqual(blockAt(text, 6), [4, 7]);
});

test("a blank line outside any block is its own block", () => {
  assert.deepEqual(blockAt(lines("a\n\nb"), 2), [2, 2]);
});

test("a line beyond the file is clamped to its last line", () => {
  assert.deepEqual(blockAt(lines("a\n\nb\nc"), 9), [3, 4]);
});

test("a Markdown file splits into Markdown and each fence body in its own language", () => {
  const text = lines("# T\n\n```mermaid\nA-->B\n```\nx\n```\nplain\n```");
  assert.deepEqual(segments(text, "markdown"), [
    { lang: "markdown", start: 1, end: 3 },
    { lang: "mermaid", start: 4, end: 4 },
    { lang: "markdown", start: 5, end: 7 },
    { lang: "", start: 8, end: 8 },
    { lang: "markdown", start: 9, end: 9 },
  ]);
});

test("a file in another language is one segment", () => {
  assert.deepEqual(segments(lines("x\n```\ny"), "ada"), [{ lang: "ada", start: 1, end: 3 }]);
});

test("the language follows the file extension", () => {
  assert.equal(language("ada/src/road_controller.adb"), "ada");
  assert.equal(language("ada/tests/src/road_tests.ads"), "ada");
  assert.equal(language("SPEC.md"), "markdown");
  assert.equal(language("model/LiftBridge.tla"), "tla");
  assert.equal(language("java/src/main/java/liftbridge/RoadController.java"), "java");
  assert.equal(language("rust/src/road_controller.rs"), "rust");
  assert.equal(language("README"), "");
});

// The drawer's state in the hash and in localStorage (Source panel Q10, Q14, Q18, Q19).
const { encodeState, decodeState } = require("./source-core.js");

test("the state encodes as src=<path>:<line>:<view>;…&tab=<i> and decodes back", () => {
  const state = {
    tabs: [{ path: "SPEC.md", line: 100, view: "c" }, { path: "ada/src/road_controller.ads", line: 7, view: "c" }],
    active: 1,
  };
  const text = "src=SPEC.md:100:c;ada/src/road_controller.ads:7:c&tab=1";
  assert.equal(encodeState(state), text);
  assert.deepEqual(decodeState(text), state);
});

test("a path with :, ;, &, %, # or a space survives the round trip", () => {
  const state = { tabs: [{ path: "docs/a b:c;d&e%f#g.md", line: 3, view: "r" }], active: 0 };
  const text = encodeState(state);
  assert.equal(text, "src=docs/a%20b%3Ac%3Bd%26e%25f%23g.md:3:r&tab=0");
  assert.deepEqual(decodeState(text), state);
});

// Verifies: the trace page's side-by-side tab of an id (Site for grading, Q6, Q15) is
// kept in the hash and localStorage like a file's tab, with view "s".
test("an id's side-by-side tab encodes as <id>:1:s and decodes back, keeping its view", () => {
  const state = { tabs: [{ path: "SPEC.md", line: 300, view: "c" }, { path: "T1", line: 1, view: "s" }], active: 1 };
  const text = "src=SPEC.md:300:c;T1:1:s&tab=1";
  assert.equal(encodeState(state), text);
  assert.deepEqual(decodeState(text), state);
  assert.equal(initialView("T1", "s"), "s");
});

test("a closed drawer encodes as nothing, and nothing decodes as no state", () => {
  assert.equal(encodeState({ tabs: [], active: -1 }), "");
  assert.equal(decodeState(""), null);
});

test("text with no well-formed tab decodes as no state", () => {
  for (const text of ["foo", "tab=1", "src=", "src=&tab=0", "src=SPEC.md", "src=SPEC.md:0:c", "src=SPEC.md:x:c",
    "src=SPEC.md:5:z", "src=SPEC.md:5:c:extra", "src=%E0%A4%A:5:c", "src=:5:c", "=&&="]) {
    assert.equal(decodeState(text), null, text);
  }
});

test("malformed tabs are dropped and the active tab follows its own entry", () => {
  const spec = { path: "SPEC.md", line: 100, view: "c" };
  const test = { path: "TEST.md", line: 4, view: "r" };
  assert.deepEqual(decodeState("src=SPEC.md:100:c;bad;TEST.md:4:r&tab=2"), { tabs: [spec, test], active: 1 });
  assert.deepEqual(decodeState("src=bad;SPEC.md:100:c;TEST.md:4:r&tab=0"), { tabs: [spec, test], active: 0 });
});

test("a missing or out-of-range tab index selects the first tab", () => {
  const tabs = [{ path: "SPEC.md", line: 1, view: "c" }, { path: "TEST.md", line: 2, view: "c" }];
  for (const tab of ["", "&tab=", "&tab=9", "&tab=-1", "&tab=1.5", "&tab=x"]) {
    assert.deepEqual(decodeState("src=SPEC.md:1:c;TEST.md:2:c" + tab), { tabs, active: 0 }, tab);
  }
});

const { keepTabs, storageKey } = require("./source-core.js");

test("tabs whose file the capture lacks are dropped on restore", () => {
  const captured = new Set(["SPEC.md", "model/LiftBridge.tla"]);
  const inCapture = (t) => captured.has(t.path);
  const state = decodeState("src=SPEC.md:9:c;gone.adb:3:c;model/LiftBridge.tla:40:c&tab=2");
  assert.deepEqual(keepTabs(state, inCapture), {
    tabs: [{ path: "SPEC.md", line: 9, view: "c" }, { path: "model/LiftBridge.tla", line: 40, view: "c" }],
    active: 1,
  });
  assert.deepEqual(keepTabs(decodeState("src=SPEC.md:9:c;gone.adb:3:c&tab=1"), inCapture),
    { tabs: [{ path: "SPEC.md", line: 9, view: "c" }], active: 0 });
  assert.equal(keepTabs(decodeState("src=gone.adb:3:c&tab=0"), inCapture), null);
});

const { traceKeep } = require("./source-core.js");

// Verifies: Site for grading, Q13, Q15: a restored drawer keeps only the tabs the trace page can show.
test("the trace page keeps a file tab whose file it captured and a side-by-side tab whose id it lists", () => {
  const index = { ids: { T1: { spec: [["SPEC.md", 300]] } }, lines: { S4: [["s4_x", "s4_x.actual.txt", 2]] } };
  const state = decodeState("src=SPEC.md:300:c;T1:1:s;S4:1:s;T9:1:s;gone.adb:3:c;T1:1:c&tab=1");
  assert.deepEqual(keepTabs(state, traceKeep(index)), {
    tabs: [{ path: "SPEC.md", line: 300, view: "c" }, { path: "T1", line: 1, view: "s" }, { path: "S4", line: 1, view: "s" }],
    active: 1,
  });
});

test("each page has its own storage key", () => {
  assert.equal(storageKey("model"), "src:model");
  assert.equal(storageKey("trace"), "src:trace");
});

// Site for grading, Q13: the player opens the drawer only from the hash; the other pages
// still restore it from localStorage.
const { startState } = require("./source-core.js");

test("a hash with tabs opens the drawer, whatever the saved state holds", () => {
  const all = () => true;
  assert.deepEqual(startState("step=4&src=SPEC.md:9:c&tab=0", "src=TEST.md:2:c&tab=0", all),
    { tabs: [{ path: "SPEC.md", line: 9, view: "c" }], active: 0 });
  assert.deepEqual(startState("src=SPEC.md:9:c&tab=0", null, all),
    { tabs: [{ path: "SPEC.md", line: 9, view: "c" }], active: 0 });
});

test("a hash with no tab falls back to the saved state, and with none saved keeps the drawer closed", () => {
  const all = () => true;
  assert.deepEqual(startState("step=4", "src=TEST.md:2:c&tab=0", all),
    { tabs: [{ path: "TEST.md", line: 2, view: "c" }], active: 0 });
  assert.equal(startState("step=4", null, all), null);
  assert.equal(startState("", null, all), null);
});

test("the tabs keep() rejects are dropped from the start state", () => {
  assert.equal(startState("src=gone.adb:3:c&tab=0", null, (t) => t.path !== "gone.adb"), null);
});

// The rendered Markdown view (Source panel Q5, Q11, Q20): the source lines of each
// top-level block, given the raw text of each top-level token as marked's lexer splits it.
const { tokenRanges } = require("./source-core.js");

test("each top-level token spans its own source lines; a blank run spans none", () => {
  // How marked 15 splits "# T\n\npara\ngraph\n\n|a|\n|-|\n|1|\n\n- x\n\n- y":
  const raws = ["# T\n", "\n", "para\ngraph\n", "\n", "|a|\n|-|\n|1|\n\n", "- x\n\n- y"];
  assert.deepEqual(tokenRanges(raws), [[1, 1], null, [3, 4], null, [6, 8], [10, 12]]);
});

const { tokenAt } = require("./source-core.js");

test("a cited line maps to the token that holds it, a mermaid diagram as a whole", () => {
  const ranges = tokenRanges(["# T\n", "\n", "```mermaid\nA-->B\n\nB-->C\n```\n", "\n", "text"]);
  assert.equal(tokenAt(ranges, 1), 0);
  for (const n of [3, 4, 5, 7]) assert.equal(tokenAt(ranges, n), 2, n);
  assert.equal(tokenAt(ranges, 9), 4);
});

test("a blank line maps to the next block, and a line past the last block to the last", () => {
  const ranges = tokenRanges(["\n", "a\n", "\n\n", "b\n", "\n"]);
  assert.equal(tokenAt(ranges, 1), 1);
  assert.equal(tokenAt(ranges, 3), 3);
  assert.equal(tokenAt(ranges, 6), 3);
  assert.equal(tokenAt(ranges, 99), 3);
});

const { initialView } = require("./source-core.js");

test("SPEC.md and TEST.md open rendered, other files in code, unless a view is asked", () => {
  assert.equal(initialView("SPEC.md"), "r");
  assert.equal(initialView("TEST.md"), "r");
  assert.equal(initialView("docs/adr/0015-showcase-replays-captured-runs.md"), "c");
  assert.equal(initialView("ada/src/road_controller.adb"), "c");
  assert.equal(initialView("SPEC.md", "c"), "c");
  assert.equal(initialView("GLOSSARY.md", "r"), "r");
});

test("only a Markdown file can be asked for rendered", () => {
  assert.equal(initialView("model/LiftBridge.tla", "r"), "c");
  assert.equal(initialView("SPEC.md", "x"), "r");
});

const { tableRow } = require("./source-core.js");

test("a table line maps to its row: header and delimiter to the header row", () => {
  // Lines 6-9: "| Id | Text |", "| :- | :- |", "| P1 | one |", "| P2 | two |"
  assert.equal(tableRow([6, 9], 6), 0);
  assert.equal(tableRow([6, 9], 7), 0);
  assert.equal(tableRow([6, 9], 8), 1);
  assert.equal(tableRow([6, 9], 9), 2);
});

test("a file with no block maps to no token", () => {
  assert.equal(tokenAt(tokenRanges(["\n\n"]), 1), -1);
});

// Issue #223: a restored tab on model.html or in the player's model mode is kept only
// when the model capture ships its file (capture_model.sources: the module and model/demos/*.tla).
const { modelShips } = require("./source-core.js");

test("the model capture ships the module and the demo modules, nothing else", () => {
  assert.equal(modelShips("model/LiftBridge.tla"), true);
  assert.equal(modelShips("model/demos/BrokenBarriers.tla"), true);
  assert.equal(modelShips("model/demos/BoatPasses.cfg"), false);
  assert.equal(modelShips("model/demos/x/Deep.tla"), false);
  assert.equal(modelShips("SPEC.md"), false);
});

// Why a tab's file could not load: a page opened from file:// cannot fetch at all;
// a served page lacks only that file. The drawer follows it with the GitHub link.
const { missingText } = require("./source-core.js");

test("a missing file gives the file:// advice only on a page opened from file://", () => {
  const local = missingText("SPEC.md", "Failed to fetch", "file:");
  assert.match(local, /^Could not load SPEC\.md \(Failed to fetch\)\. /);
  assert.match(local, /python3 site\/serve\.py/);
  const served = missingText("SPEC.md", "HTTP 404", "https:");
  assert.match(served, /^Could not load SPEC\.md \(HTTP 404\)\. /);
  assert.match(served, /capture does not include this file/);
  assert.doesNotMatch(served, /file:\/\/|serve\.py/);
});

// The player's step in the hash, beside the drawer's src= and tab= (player traceability, Q5).
const { stepOf, withStep, withState } = require("./source-core.js");

test("step=N in the hash is step N, whatever the drawer fields around it", () => {
  assert.equal(stepOf("step=17"), 17);
  assert.equal(stepOf("src=SPEC.md:1:c&tab=0&step=3"), 3);
  assert.equal(stepOf("step=0"), 0);
});

test("a missing or malformed step is no step", () => {
  for (const text of ["", "src=SPEC.md:1:c&tab=0", "step=", "step=x", "step=-1", "step=1.5", "step"]) {
    assert.equal(stepOf(text), null, text);
  }
});

test("writing a step keeps the drawer's fields, and step 0 (at rest) leaves none", () => {
  assert.equal(withStep("", 17), "step=17");
  assert.equal(withStep("src=SPEC.md:1:c&tab=0", 4), "src=SPEC.md:1:c&tab=0&step=4");
  assert.equal(withStep("src=SPEC.md:1:c&tab=0&step=4", 9), "src=SPEC.md:1:c&tab=0&step=9");
  assert.equal(withStep("src=SPEC.md:1:c&tab=0&step=4", 0), "src=SPEC.md:1:c&tab=0");
  assert.equal(withStep("step=4", 0), "");
});

test("writing the drawer's state keeps the step, and a closed drawer leaves the step alone", () => {
  const state = { tabs: [{ path: "SPEC.md", line: 100, view: "c" }], active: 0 };
  assert.equal(withState("step=17", state), "step=17&src=SPEC.md:100:c&tab=0");
  assert.equal(withState("src=TEST.md:2:r&tab=0&step=17", state), "src=SPEC.md:100:c&tab=0&step=17");
  assert.equal(withState("src=TEST.md:2:r&tab=0&step=17", { tabs: [], active: -1 }), "step=17");
  assert.equal(withState("", { tabs: [], active: -1 }), "");
  assert.deepEqual(decodeState(withState("step=17", state)), state);
});

// The run header's buttons and the drawer's expected-log grammar (player traceability, Q10).
const { testRow } = require("./source-core.js");

test("a scenario's TEST.md row is the table line that starts with its S number", () => {
  const text = lines("# TEST\n\n| S1 | s1_main.txt | x |\n| S10 | s10_arrives_min_open.txt | y |\n| S11 | z |");
  assert.equal(testRow(text, "s1_main"), 3);
  assert.equal(testRow(text, "s10_arrives_min_open"), 4);
  assert.equal(testRow(text, "s12_barriers_stuck_down"), null);
  assert.equal(testRow(text, "live"), null);
});

test("an expected log has its own grammar; other .txt files have none", () => {
  assert.equal(language("scenarios/s1_main.expected.txt"), "expected");
  assert.equal(language("scenarios/s1_main.txt"), "");
});

// An id chip's locations, ranked and grouped by language (player traceability, Q8, Q11,
// Q12; site for grading, Q8).
const { idLocations } = require("./source-core.js");

// The kinds ids.json lists (site/capture.py's KINDS), in its order.
const KINDS = [["spec", "SPEC.md", "SPEC.md"], ["tla", "TLA+", "TLA+"],
  ["ada", "Ada", "Ada"], ["proof", "SPARK proof", "Ada"], ["aunit", "AUnit", "Ada"],
  ["java", "Java", "Java"], ["junit", "JUnit", "Java"],
  ["rust", "Rust", "Rust"], ["rust_test", "Rust tests", "Rust"]].map(([key, label, language]) => ({ key, label, language }));

test("an id's precise locations are grouped by kind, SPARK proof apart from AUnit, Ada's unit-level ones in one row", () => {
  const where = {
    spec: [["SPEC.md", 46]],
    tla: [["model/LiftBridge.tla", 80, "precise"]],
    ada: [["ada/src/a.ads", 6, "unit"], ["ada/src/a.adb", 40, "precise"]],
    proof: [["ada/src/a.ads", 120, "precise"]],
    aunit: [["ada/tests/src/t.adb", 251, "unit"], ["ada/tests/src/t.adb", 300, "precise"]],
  };
  assert.deepEqual(idLocations(where, KINDS), {
    first: ["SPEC.md", 46],
    groups: [
      ["SPEC.md", [["SPEC.md", 46]], false],
      ["TLA+", [["model/LiftBridge.tla", 80]], false],
      ["Ada", [["ada/src/a.adb", 40]], false],
      ["SPARK proof", [["ada/src/a.ads", 120]], false],
      ["AUnit", [["ada/tests/src/t.adb", 300]], false],
      ["Ada, unit-level", [["ada/src/a.ads", 6], ["ada/tests/src/t.adb", 251]], true],
    ],
  });
});

test("each language's locations come together, Ada, then Java, then Rust, each closed by its unit-level row", () => {
  const where = {
    spec: [["SPEC.md", 300]], tla: [], ada: [["ada/src/r.adb", 44, "precise"]], proof: [], aunit: [["ada/tests/src/t.adb", 9, "unit"]],
    java: [["java/src/main/java/R.java", 83, "unit"], ["java/src/main/java/R.java", 120, "precise"]],
    junit: [["java/src/test/java/RTest.java", 19, "unit"], ["java/src/test/java/RTest.java", 70, "precise"]],
    rust: [["rust/src/r.rs", 150, "precise"]],
    rust_test: [["rust/src/r.rs", 400, "unit"]],
  };
  assert.deepEqual(idLocations(where, KINDS).groups, [
    ["SPEC.md", [["SPEC.md", 300]], false],
    ["Ada", [["ada/src/r.adb", 44]], false],
    ["Ada, unit-level", [["ada/tests/src/t.adb", 9]], true],
    ["Java", [["java/src/main/java/R.java", 120]], false],
    ["JUnit", [["java/src/test/java/RTest.java", 70]], false],
    ["Java, unit-level", [["java/src/main/java/R.java", 83], ["java/src/test/java/RTest.java", 19]], true],
    ["Rust", [["rust/src/r.rs", 150]], false],
    ["Rust, unit-level", [["rust/src/r.rs", 400]], true],
  ]);
});

test("the popover follows the kinds ids.json lists: their labels, their order and their languages", () => {
  const kinds = [{ key: "rust_test", label: "Rust tests", language: "Rust" }, { key: "spec", label: "SPEC.md", language: "SPEC.md" }];
  const where = { spec: [["SPEC.md", 300]], rust_test: [["rust/src/r.rs", 400, "precise"]], ada: [["ada/src/r.adb", 44, "precise"]] };
  assert.deepEqual(idLocations(where, kinds), {
    first: ["rust/src/r.rs", 400],
    groups: [["Rust tests", [["rust/src/r.rs", 400]], false], ["SPEC.md", [["SPEC.md", 300]], false]],
  });
});

test("an id with only unit-level locations opens the first of them; one with none opens nothing", () => {
  const unitOnly = { spec: [], tla: [], ada: [], proof: [], aunit: [], rust: [["rust/src/r.rs", 6, "unit"]] };
  assert.deepEqual(idLocations(unitOnly, KINDS), { first: ["rust/src/r.rs", 6], groups: [["Rust, unit-level", [["rust/src/r.rs", 6]], true]] });
  assert.deepEqual(idLocations(undefined, KINDS), { first: null, groups: [] });
  assert.deepEqual(idLocations(unitOnly, undefined), { first: null, groups: [] });  // the player's index before ids.json loads
});

// The trace page (player traceability, Q3): its links to the player and its rows.
const { playerHref } = require("./source-core.js");

test("a scenario line links to the player at its run and step", () => {
  assert.equal(playerHref("s1_main", "s1_main.actual.txt", 3), "player.html?run=s1_main#step=3");
  assert.equal(playerHref("s3_give_up_race", "s3_give_up_race.run10.actual.txt", 17),
    "player.html?run=s3_give_up_race&log=run10#step=17");
});

// Verifies: each compare column opens its language's run in the player, Ada, the
// player's own, with no impl=, Java and Rust with theirs (Site for grading, Q6/Q15).
test("a link to the player names Java's or Rust's run with impl=, Ada's with none, and no step when none is given", () => {
  assert.equal(playerHref("s1_main", "s1_main.actual.txt", null), "player.html?run=s1_main");
  assert.equal(playerHref("s1_main", "s1_main.actual.txt", null, "ada"), "player.html?run=s1_main");
  assert.equal(playerHref("s1_main", "s1_main.actual.txt", null, "java"), "player.html?run=s1_main&impl=java");
  assert.equal(playerHref("s3_give_up_race", "s3_give_up_race.run4.actual.txt", null, "rust"),
    "player.html?run=s3_give_up_race&impl=rust&log=run4");
  assert.equal(playerHref("s3_give_up_race", "s3_give_up_race.run4.actual.txt", 5, "java"),
    "player.html?run=s3_give_up_race&impl=java&log=run4#step=5");
});

// Verifies: the player's scenario and implementation pickers open a scenario in a language
// with no run named, so the page opens its first (Site for grading, Q14, Q15).
test("a link to the player with no run file names no log=, the scenario maybe none", () => {
  assert.equal(playerHref("s1_main", null, null, "java"), "player.html?run=s1_main&impl=java");
  assert.equal(playerHref("s2_give_up", null, null, "ada"), "player.html?run=s2_give_up");
  assert.equal(playerHref("", null, null, "rust"), "player.html?run=&impl=rust");
});

const { runIndex } = require("./source-core.js");

test("the player opens the run log= names, else the first", () => {
  const files = ["s3_give_up_race.run1.actual.txt", "s3_give_up_race.run10.actual.txt", "s3_give_up_race.run2.actual.txt"];
  assert.equal(runIndex(files, "s3_give_up_race", "run2"), 2);
  assert.equal(runIndex(files, "s3_give_up_race", "run10"), 1);
  assert.equal(runIndex(files, "s3_give_up_race", "run7"), 0);
  assert.equal(runIndex(files, "s3_give_up_race", null), 0);
});

const { traceRows } = require("./source-core.js");

test("every id gets a row with all nine location cells (Ada, Java and Rust) and its scenario lines, an empty cell empty", () => {
  const index = {
    kinds: KINDS,
    ids: {
      J1: { spec: [["SPEC.md", 39]], tla: [], ada: [["ada/src/r.ads", 6, "unit"]], proof: [], aunit: [] },
      T1: { spec: [["SPEC.md", 300]], tla: [["model/LiftBridge.tla", 80, "precise"]], ada: [], proof: [], aunit: [],
        junit: [["java/src/test/java/T.java", 9, "unit"]] },
    },
    lines: { T1: [["s1_main", "s1_main.actual.txt", 1], ["s5_car_stays", "s5_car_stays.actual.txt", 1]] },
  };
  assert.deepEqual(traceRows(index), [
    { id: "J1", cells: [
      ["SPEC.md", [["SPEC.md", 39]]], ["TLA+", []], ["Ada", [["ada/src/r.ads", 6, "unit"]]], ["SPARK proof", []], ["AUnit", []],
      ["Java", []], ["JUnit", []], ["Rust", []], ["Rust tests", []],
    ], lines: [] },
    { id: "T1", cells: [
      ["SPEC.md", [["SPEC.md", 300]]], ["TLA+", [["model/LiftBridge.tla", 80, "precise"]]], ["Ada", []], ["SPARK proof", []], ["AUnit", []],
      ["Java", []], ["JUnit", [["java/src/test/java/T.java", 9, "unit"]]], ["Rust", []], ["Rust tests", []],
    ], lines: [["s1_main", "s1_main.actual.txt", 1], ["s5_car_stays", "s5_car_stays.actual.txt", 1]] },
  ]);
});

test("an id exercised by a scenario line but given no location still gets a row", () => {
  const rows = traceRows({ kinds: KINDS, ids: {}, lines: { S4: [["s4_x", "s4_x.actual.txt", 2]] } });
  assert.deepEqual(rows.map((r) => [r.id, r.cells.map(([, l]) => l.length), r.lines.length]), [["S4", [0, 0, 0, 0, 0, 0, 0, 0, 0], 1]]);
});

const { capturedPaths } = require("./source-core.js");

test("the captured files are every path ids.json cites", () => {
  const ids = { J1: { spec: [["SPEC.md", 39]], ada: [["ada/src/r.ads", 6, "unit"]] }, T1: { spec: [["SPEC.md", 300]], tla: [] } };
  assert.deepEqual([...capturedPaths(ids)], ["SPEC.md", "ada/src/r.ads"]);
});

const { verifiesGroups } = require("./source-core.js");

// Verifies: a scenario's `Verifies:` list in the run header (player traceability, Q4, Q15).
test("a scenario's ids are grouped by kind in SPEC.md's order, each from a range keeping its text", () => {
  const text = "J1, D13, P1 to P3, P9; T1 (in Open), T7 to T8.";
  const ids = ["J1", "D13", "P1", "P2", "P3", "P9", "T1", "T7", "T8"];  // as capture.py expands them
  assert.deepEqual(verifiesGroups(text, ids), [
    ["Journeys", [{ id: "J1", range: null }]],
    ["Properties", [{ id: "P1", range: "P1 to P3" }, { id: "P2", range: "P1 to P3" }, { id: "P3", range: "P1 to P3" }, { id: "P9", range: null }]],
    ["Transitions", [{ id: "T1", range: null }, { id: "T7", range: "T7 to T8" }, { id: "T8", range: "T7 to T8" }]],
    ["Decisions", [{ id: "D13", range: null }]],
  ]);
});

test("AS ids are assumptions, not alternative flows, and M ids state machines", () => {
  const groups = verifiesGroups("A1, AS1 to AS2, M1.", ["A1", "AS1", "AS2", "M1"]);
  assert.deepEqual(groups, [
    ["Alternative flows", [{ id: "A1", range: null }]],
    ["Assumptions", [{ id: "AS1", range: "AS1 to AS2" }, { id: "AS2", range: "AS1 to AS2" }]],
    ["State machines", [{ id: "M1", range: null }]],
  ]);
});

// Verifies: the drawing's labels keep about 11 px rendered at any width (player traceability, Q14).
const { labelSize } = require("./source-core.js");
const view = { width: 640, height: 340 };  // the player's drawing

test("a label's size in the drawing's units renders at 11 px whatever the drawing's size", () => {
  assert.equal(labelSize({ width: 640, height: 340 }, view), 11);   // drawn at its own size
  assert.equal(labelSize({ width: 320, height: 170 }, view), 22);   // half size on a phone: twice the units
  assert.equal(labelSize({ width: 1280, height: 170 }, view), 22);  // a box wider than the drawing: its height sets the scale
});

test("an unmeasured drawing keeps the default size", () => {
  assert.equal(labelSize({ width: 0, height: 0 }, view), 11);  // hidden, or not laid out yet
});

// Verifies: Play follows the captured gaps at the chosen speed, a gap longer than 3 s
// at that speed shortened to 3 s and labelled with the run time it skips (player traceability, Q6).
const { playDelay } = require("./source-core.js");

test("a gap plays at the chosen speed", () => {
  assert.deepEqual(playDelay(1000, 1), { wait: 1000, label: "" });
  assert.deepEqual(playDelay(1000, 4), { wait: 250, label: "" });
  assert.deepEqual(playDelay(32000, 16), { wait: 2000, label: "" });
});

test("a gap longer than 3 s at the speed is shortened to 3 s and labelled", () => {
  assert.deepEqual(playDelay(30000, 1), { wait: 3000, label: "+27 s" });
  assert.deepEqual(playDelay(20000, 4), { wait: 3000, label: "+8 s" });  // 20 s of run, 12 s of it played
  assert.deepEqual(playDelay(3000, 1), { wait: 3000, label: "" });       // exactly 3 s is not shortened
});

test("a gap shortened by less than a second still says so", () => {
  assert.deepEqual(playDelay(3052, 1), { wait: 3000, label: "+1 s" });   // s18_late_barriers_confirm's gap
  assert.deepEqual(playDelay(12400, 4), { wait: 3000, label: "+1 s" });  // s3_give_up_race's at 4×
  assert.deepEqual(playDelay(5038, 1), { wait: 3000, label: "+2 s" });   // s12_barriers_stuck_down's: 2.04 s, not 3
});

test("lines logged together play without a wait", () => {
  assert.deepEqual(playDelay(0, 1), { wait: 0, label: "" });
});

// Verifies: each controller box shows its running timer from Out(X, StartTimer(n)) to
// Out(X, StopTimer) or its expiry line In(X, Timeout), the time left from the captured ms,
// derived from the log lines only (player traceability, Q7; SPEC.md D15).
const { runningTimers } = require("./source-core.js");

test("a timer runs from its StartTimer to its StopTimer, its time left from the captured ms", () => {
  const steps = runningTimers([
    [1000, "Out(Road, StartTimer(5000))"],
    [2500, "In(Road, BarriersDown)"],
    [4000, "Out(Road, StopTimer)"],
    [4100, "Out(Road, Release)"],
  ]);
  assert.equal(steps.length, 5);  // the rest step, then one per line
  assert.deepEqual(steps[0], {});
  assert.deepEqual(steps[1], { Road: { length: 5000, left: 5000 } });
  assert.deepEqual(steps[2], { Road: { length: 5000, left: 3500 } });
  assert.deepEqual(steps[3], { Road: { length: 5000, left: 2000, ended: "stopped" } });
  assert.deepEqual(steps[4], {});
});

test("a timer ends at its expiry line, its time left never below zero", () => {
  const steps = runningTimers([
    [1118, "Out(Road, StartTimer(5000))"],
    [6156, "In(Road, Timeout)"],
    [6156, "Out(Road, Alarm)"],
  ]);  // s12_barriers_stuck_down's run: the Timeout is received 38 ms after the deadline
  assert.deepEqual(steps[2], { Road: { length: 5000, left: 0, ended: "expired" } });
  assert.deepEqual(steps[3], {});
});

test("a StartTimer replaces the running timer, and each controller keeps its own", () => {
  const steps = runningTimers([
    [0, "Out(Road, StartTimer(5000))"],
    [1000, "Out(Span, StartTimer(20000))"],
    [3000, "Out(Road, StopTimer)"],
    [3000, "Out(Road, Light(Green))"],
    [3000, "Out(Road, StartTimer(30000))"],
    [4000, "In(Span, Timeout)"],
  ]);
  assert.deepEqual(steps[2], { Road: { length: 5000, left: 4000 }, Span: { length: 20000, left: 20000 } });
  assert.deepEqual(steps[4], { Span: { length: 20000, left: 18000 } });
  assert.deepEqual(steps[5], { Road: { length: 30000, left: 30000 }, Span: { length: 20000, left: 18000 } });
  assert.deepEqual(steps[6], { Road: { length: 30000, left: 29000 }, Span: { length: 20000, left: 17000, ended: "expired" } });
});

test("a StopTimer or Timeout with no running timer shows nothing", () => {
  assert.deepEqual(runningTimers([[0, "Out(River, StopTimer)"], [10, "In(Road, Timeout)"]]), [{}, {}, {}]);
});

// Site for grading, Q12: a narration that is only ids or a constant counts as none, so
// the scene's sentence falls back to the generated one.
const { narration } = require("./source-core.js");

test("a narration of only ids or a constant counts as none", () => {
  for (const text of ["T15", "BARRIER_TIME", "T10; P4: BOAT_WAIT_LIMIT", "P5: ROAD_REOPEN_LIMIT (71 s); P14", "AS5", "", null]) {
    assert.equal(narration(text), null, String(text));
  }
});

test("a narration that says something is kept whole, its ids included", () => {
  for (const text of ["T4: the span is clear", "T15 (car 3 arrived at the red road light at 25 s)",
    "late confirmation: logged and ignored in Fault (P11, P12, D14)"]) {
    assert.equal(narration(text), text);
  }
});

// Site for grading, Q14: an unknown run= names no scenario, so the player picks none.
const { runOf } = require("./source-core.js");

test("run= names its scenario, and no run= the first", () => {
  const names = ["s1_main", "s2_give_up"];
  assert.equal(runOf(names, "s2_give_up"), "s2_give_up");
  assert.equal(runOf(names, null), "s1_main");
  assert.equal(runOf(names, ""), "s1_main");
});

test("an unknown run= names no scenario", () => {
  assert.equal(runOf(["s1_main", "s2_give_up"], "S1"), null);
  assert.equal(runOf([], "s1_main"), null);
});

// Verifies: a log row other than the current one shows its expected line as a short
// marker in line: the label, each bound with its ✓, or "gap" (Site for grading, Q21).
const { rowMarker } = require("./source-core.js");

const entry = (fields) => Object.assign({ line: 9, narration: "", label: null, bounds: [], gap: false }, fields);

test("a labelled line is marked with its label", () => {
  assert.deepEqual(rowMarker(entry({ label: "t1", narration: "T9: boat 1 at the approach" })), [{ kind: "label", text: "t1" }]);
});

test("a bound is marked with its kind, time and label, and a ✓", () => {
  assert.deepEqual(rowMarker(entry({ bounds: [{ kind: "within", ms: 30000, of: "t1", measured: 19267 }] })),
    [{ kind: "bound", text: "within 30.0 s of t1 ✓" }]);
  assert.deepEqual(rowMarker(entry({ bounds: [{ kind: "after", ms: 1500, of: "t3", measured: 1509 }] })),
    [{ kind: "bound", text: "after 1.5 s of t3 ✓" }]);
});

test("a label comes before the bounds, each bound marked", () => {
  const e = entry({ label: "t6", bounds: [{ kind: "after", ms: 5000, of: "t1", measured: 5032 }, { kind: "within", ms: 5000, of: "t1", measured: 5032 }] });
  assert.deepEqual(rowMarker(e), [{ kind: "label", text: "t6" }, { kind: "bound", text: "after 5.0 s of t1 ✓" }, { kind: "bound", text: "within 5.0 s of t1 ✓" }]);
});

test("a line in a … gap is marked gap, whatever the gap line carries", () => {
  assert.deepEqual(rowMarker(entry({ gap: true, label: "t2", narration: "a car may pass" })), [{ kind: "gap", text: "gap" }]);
});

test("a line with no label, bound or gap, or no expected line, has no marker", () => {
  assert.deepEqual(rowMarker(entry({ narration: "T13" })), []);
  assert.deepEqual(rowMarker(undefined), []);
  assert.deepEqual(rowMarker(null), []);
});

// Verifies: a bound is said in the same seconds as the run's times, in a row's marker
// and in the current row's full annotation with the time measured (Site for grading, Q21).
const { boundText } = require("./source-core.js");

test("a bound is its kind, its time in seconds and the label it counts from", () => {
  assert.equal(boundText({ kind: "within", ms: 30000, of: "t1", measured: 19267 }), "within 30.0 s of t1");
  assert.equal(boundText({ kind: "after", ms: 1500, of: "t3", measured: 1509 }), "after 1.5 s of t3");
});

// Verifies: a captured line's time, from its run's start, in seconds to the tenth, as the
// compare page's columns show it (Site for grading, Q6/Q15).
const { seconds } = require("./source-core.js");

test("a run time is said in seconds to the tenth", () => {
  assert.equal(seconds(0), "0.0 s");
  assert.equal(seconds(10060), "10.1 s");
  assert.equal(seconds(71000), "71.0 s");
});

// Verifies: the coverage counts per id kind that the landing page and the trace page both
// show, from the captured reverse index (Site for grading, Q10): only the kinds a scenario
// line can carry, transitions, properties and decisions, in that order; an id with no
// scenario line stays in the denominator, and a kind with no id is left out.
const { coverageCounts } = require("./source-core.js");

test("transitions, properties and decisions count the ids a scenario line exercises, out of all their ids", () => {
  const spec = { spec: [["SPEC.md", 1]] };
  const index = {
    ids: { P1: spec, T1: spec, T2: spec, T3: spec, D4: spec, D9: spec, AS1: spec, A1: spec, J1: spec },
    lines: { T1: [["s1_main", "s1_main.actual.txt", 1]], T3: [["s1_main", "s1_main.actual.txt", 4]], P1: [], D9: [["s2_x", "s2_x.actual.txt", 3]] },
  };
  assert.deepEqual(coverageCounts(index).map(({ kind, label, exercised, total }) => ({ kind, label, exercised, total })), [
    { kind: "T", label: "Transitions", exercised: 2, total: 3 },
    { kind: "P", label: "Properties", exercised: 0, total: 1 },
    { kind: "D", label: "Decisions", exercised: 1, total: 2 },
  ]);
});

test("an id that only a scenario line names counts too, as on the trace page; a kind with no id is left out", () => {
  assert.deepEqual(coverageCounts({ ids: {}, lines: { T36: [["s4_x", "s4_x.actual.txt", 2]] } }),
    [{ kind: "T", label: "Transitions", exercised: 1, total: 1, verified: 0, reason: null }]);
});

// Verifies: site coverage gaps, Q6, Q7: of the ids no scenario line exercises, the second
// count is those a unit test (AUnit, JUnit, Rust tests), a SPARK proof or a TLA+ action
// verifies; an Implements: tag (the ada, java and rust cells) does not count.
test("the second count counts tests, proofs and TLA+ actions, and ignores Implements: tags", () => {
  const index = {
    base: "https://github.com/o/r/blob/abc/",
    ids: {
      T1: { tla: [["model/LiftBridge.tla", 9, "precise"]] },
      T2: { aunit: [["ada/tests/t.adb", 3, "unit"]] },
      T3: { proof: [["ada/src/r.ads", 7, "precise"]] },
      T4: { junit: [["java/T.java", 1, "unit"]], rust_test: [] },
      T5: { rust_test: [["rust/tests/t.rs", 2, "unit"]] },
      T6: { ada: [["ada/src/r.adb", 1, "unit"]], java: [["java/R.java", 1, "unit"]], rust: [["rust/src/r.rs", 1, "unit"]] },
      T7: { spec: [["SPEC.md", 1]], tla: [], aunit: [] },
      D1: { ada: [["ada/src/b.ads", 9, "unit"]] },
    },
    lines: { T7: [["s1_main", "s1_main.actual.txt", 1]] },
  };
  const [t, d] = coverageCounts(index);
  assert.deepEqual([t.exercised, t.total, t.verified], [1, 7, 5]);
  assert.deepEqual([d.exercised, d.total, d.verified], [0, 1, 0]);
  assert.equal(t.reason.href, "https://github.com/o/r/blob/abc/TEST.md#1-criteria");
  assert.equal(t.reason.source, "TEST.md, criterion 1");
  assert.equal(d.reason.source, "TEST.md, criterion 4's design-conformance review");
});

// Verifies: site coverage gaps, Q4: each kind's reason links its source.
test("each counted kind with a gap has a reason linking its source; a kind with none has no reason", () => {
  const index = { ids: { T1: {}, P1: {}, P2: {}, D1: {} }, lines: { P1: [["s1_main", "s1_main.actual.txt", 1]], P2: [["s1_main", "s1_main.actual.txt", 2]] } };
  const [t, p, d] = coverageCounts(index);
  assert.equal(t.reason.href, "TEST.md#1-criteria");
  assert.equal(p.reason, null);
  assert.equal(d.reason.href, "TEST.md#1-criteria");
  const gap = coverageCounts({ ids: { P1: {} }, lines: {} })[0];
  assert.equal(gap.reason.source, "safetycheck, TEST.md section 3.2");
  assert.equal(gap.reason.href, "TEST.md#32-safety-over-the-whole-log-formal-model-checking-and-the-one-checking-step");
});

// Verifies: site coverage gaps, Q6: the trace page points an id no line exercises to its
// tests, proofs and TLA+ actions, in ids.json's kinds order, and to none of its Implements: tags.
test("an id's verifying locations are its TLA+, proof and test cells, the empty ones left out", () => {
  const { verifiedBy } = require("./source-core.js");
  const index = { kinds: KINDS, ids: { T35: {
    spec: [["SPEC.md", 397]], tla: [["model/LiftBridge.tla", 543, "precise"]], ada: [["ada/src/r.adb", 81, "precise"]],
    proof: [["ada/src/r.ads", 228, "precise"]], aunit: [], junit: [["java/T.java", 4, "unit"]],
  } } };
  assert.deepEqual(verifiedBy(index, "T35"), [
    ["TLA+", [["model/LiftBridge.tla", 543, "precise"]]], ["SPARK proof", [["ada/src/r.ads", 228, "precise"]]], ["JUnit", [["java/T.java", 4, "unit"]]],
  ]);
  assert.deepEqual(verifiedBy(index, "D1"), []);
});

test("kinds no scenario line carries are not counted", () => {
  const spec = { spec: [["SPEC.md", 1]] };
  assert.deepEqual(coverageCounts({ ids: { J1: spec, AS2: spec, X3: spec, S1: spec, M1: spec }, lines: {} }), []);
});

// Verifies: a run's captured verdicts, said once for both pages: the compare page's
// column header in one phrase, with the alternative an `or` scenario's run matched
// (Site for grading, Q6/Q15); the player's one pill per check, short so that the header
// stays one line, and said whole in its tooltip (Q17, Q18).
const { runVerdict } = require("./source-core.js");

const verdicts = (matched, violations) => ({ tracecheck: { matched, problems: [] }, safetycheck: violations });
const said = (v) => [v.pass, v.text];

test("a run that passes both checks passes, naming its alternative when the expected log has several", () => {
  assert.deepEqual(said(runVerdict(verdicts(1, []), 1)), [true, "passes"]);
  assert.deepEqual(said(runVerdict(verdicts(4, []), 4)), [true, "passes · alternative 4 of 4"]);
});

test("a run that fails says which check it fails", () => {
  assert.deepEqual(said(runVerdict(verdicts(0, []), 4)), [false, "fails tracecheck"]);
  assert.deepEqual(said(runVerdict(verdicts(2, ["P1 violated at line 7"]), 4)), [false, "fails safetycheck · alternative 2 of 4"]);
  assert.deepEqual(said(runVerdict(verdicts(null, ["P1 violated at line 7"]), 1)), [false, "fails tracecheck and safetycheck"]);
});

test("a run with no tracecheck verdict is judged by safetycheck alone", () => {
  assert.deepEqual(said(runVerdict({ safetycheck: [] }, 4)), [true, "passes safetycheck"]);
  assert.deepEqual(said(runVerdict({ safetycheck: ["P1 violated at line 7"] }, 4)), [false, "fails safetycheck"]);
});

test("each check gets a short pill and its whole verdict for the tooltip", () => {
  assert.deepEqual(runVerdict(verdicts(1, []), 1).checks, [
    { pass: true, short: "tracecheck ✓", long: "tracecheck: matches" },
    { pass: true, short: "safetycheck ✓", long: "safetycheck: safe" },
  ]);
  assert.deepEqual(runVerdict(verdicts(2, []), 4).checks[0], { pass: true, short: "tracecheck ✓ 2 of 4", long: "tracecheck: matches alternative 2 of 4" });
  assert.deepEqual(runVerdict(verdicts(0, ["P1 violated at line 7", "P3 violated at line 9"]), 4).checks, [
    { pass: false, short: "tracecheck ✗", long: "tracecheck: fails" },
    { pass: false, short: "safetycheck ✗ 2", long: "safetycheck: 2 violation(s)" },
  ]);
});

test("a run with no tracecheck verdict gets a safetycheck pill only", () => {
  assert.deepEqual(runVerdict({ safetycheck: [] }, 1).checks, [{ pass: true, short: "safetycheck ✓", long: "safetycheck: safe" }]);
});

// Verifies: Site for grading, Q23: every page names an implementation the same way, from
// one map: "Ada/SPARK", as the pages' prose calls it, "Java" and "Rust".
test("each implementation has one name on every page", () => {
  const { languageName } = require("./source-core.js");
  assert.deepEqual(["ada", "java", "rust"].map(languageName), ["Ada/SPARK", "Java", "Rust"]);
  assert.equal(languageName("cobol"), "cobol");
});

// Verifies: Site for grading, Q6, Q15, Q23: the three implementations are listed once, in
// the columns' and panes' order, each with its key, its name on the pages and the folder of
// its runs under runs/ (capture.py's Language.out); Ada's is the player's own.
test("the implementations are listed once: key, name and runs' folder", () => {
  const { IMPLEMENTATIONS, DEFAULT_IMPLEMENTATION } = require("./source-core.js");
  assert.deepEqual(IMPLEMENTATIONS.map((i) => [i.key, i.name, i.dir]),
    [["ada", "Ada/SPARK", ""], ["java", "Java", "java/"], ["rust", "Rust", "rust/"]]);
  assert.equal(DEFAULT_IMPLEMENTATION, "ada");
});

// Verifies: a column per language, its runs read from the folder the capture lists for
// it, and empty when the capture has none (Site for grading, Q6/Q15); titled with the
// names every page uses (Q23).
test("the three implementations take their folders from summary.json, or the capture's own when it has none", () => {
  const { implementations } = require("./source-core.js");
  const summary = { implementations: [{ name: "ada", dir: "" }, { name: "java", dir: "java/" }, { name: "rust", dir: "rust/" }] };
  assert.deepEqual(implementations(summary).map((i) => [i.name, i.dir]), [["ada", ""], ["java", "java/"], ["rust", "rust/"]]);
  assert.deepEqual(implementations(null).map((i) => [i.name, i.dir]), [["ada", ""], ["java", "java/"], ["rust", "rust/"]]);
  assert.deepEqual(implementations({ implementations: [{ name: "ada", dir: "" }] }).map((i) => [i.name, i.dir]),
    [["ada", ""], ["java", null], ["rust", null]]);
  assert.deepEqual(implementations(null).map((i) => i.title), ["Ada/SPARK", "Java", "Rust"]);
});

const { sideBySide } = require("./source-core.js");

// Verifies: a trace row opens the id's Ada, Java and Rust code side by side (Site for
// grading, Q6, Q15): each language's code, precise before unit-level, and only when it has
// no code location its proof or tests, precise before unit-level; else none.
test("an id's side-by-side panes are Ada, Java and Rust, each at its code, precise before unit-level", () => {
  const where = {
    spec: [["SPEC.md", 300]],
    ada: [["ada/src/r.adb", 3, "unit"], ["ada/src/r.adb", 92, "precise"]],
    proof: [["ada/src/r.ads", 186, "precise"]],
    java: [["java/src/main/java/R.java", 5, "unit"]],
    junit: [["java/src/test/java/T.java", 9, "precise"]],
    rust: [["rust/src/road.rs", 12, "unit"]],
    rust_test: [["rust/tests/t.rs", 40, "unit"]],
  };
  assert.deepEqual(sideBySide(where, KINDS), [
    { language: "Ada", name: "Ada/SPARK", label: "Ada", path: "ada/src/r.adb", line: 92 },
    { language: "Java", name: "Java", label: "Java, unit-level", path: "java/src/main/java/R.java", line: 5 },
    { language: "Rust", name: "Rust", label: "Rust, unit-level", path: "rust/src/road.rs", line: 12 },
  ]);
});

test("a language with no code location for the id opens its proof or tests, precise first", () => {
  const where = {
    proof: [["ada/src/r.ads", 186, "precise"]],
    aunit: [["ada/tests/src/t.adb", 7, "precise"]],
    junit: [["java/src/test/java/T.java", 3, "unit"], ["java/src/test/java/T.java", 9, "precise"]],
  };
  assert.deepEqual(sideBySide(where, KINDS).map((p) => [p.label, p.path, p.line]), [
    ["SPARK proof", "ada/src/r.ads", 186],
    ["JUnit", "java/src/test/java/T.java", 9],
    [null, null, null],
  ]);
});

test("a language with no location for the id keeps its pane, saying none", () => {
  assert.deepEqual(sideBySide({ spec: [["SPEC.md", 1]] }, KINDS).map((p) => [p.language, p.path]),
    [["Ada", null], ["Java", null], ["Rust", null]]);
});

// Verifies: Site for grading, Q10: an id's kind is its letters before the number, AS
// apart from A, so every count and group sorts ids the same way.
test("an id's kind is its leading letters, AS apart from A", () => {
  const { kindOf } = require("./source-core.js");
  assert.deepEqual(["T12", "AS2", "A3", "S1", "J10"].map(kindOf), ["T", "AS", "A", "S", "J"]);
});

// ---- The controller panel's pure part (Site for grading, Q3, Q11, Q16), driven by SPEC.md's
// own state machines M1 to M3. These tests were machine-core.test.js; they live here, in
// source-core.js's own test file, since what they test is in source-core.js. They read
// SPEC.md as captured in runs/src/, the copy the player reads, and one test holds that
// copy equal to the repository's SPEC.md.
const fs = require("node:fs");
const path = require("node:path");
const { stateMachines, transitionOf, panelTab, machineSteps, actorOf, CONTROLLERS } = require("./source-core.js");

const SPEC = fs.readFileSync(path.join(__dirname, "runs", "src", "SPEC.md"), "utf8");
const M = stateMachines(SPEC);

// Verifies: the panel draws the SPEC.md the repository holds (Site for grading, Q3).
test("the captured SPEC.md the panel reads is the repository's SPEC.md", () => {
  assert.equal(SPEC, fs.readFileSync(path.join(__dirname, "..", "SPEC.md"), "utf8"));
});

// Verifies: each tab's diagram is SPEC.md's M1, M2 or M3, as its Mermaid source says it (Site for grading, Q3, Q16).
test("SPEC.md's three controller diagrams are found by their composite state", () => {
  assert.deepEqual(Object.keys(M).sort(), ["River", "Road", "Span"]);
  assert.match(M.Road, /^stateDiagram-v2\n/);
  assert.match(M.Road, /state RoadController \{/);
  assert.match(M.River, /Idle --> Waiting: T9 ApproachOccupied/);
  assert.match(M.Span, /RoadHolds --> Revoking: T13 Request \/ Revoke/);
  assert.doesNotMatch(M.Span, /```/);
});

// Verifies: a line's Tn highlights its edge, found by the label's id (Site for grading, Q11).
test("a Tn on an edge is that edge: its index among the diagram's arrows, its source and target", () => {
  // Road: [*] --> Open is arrow 0, Open --> Closing (T3) arrow 1.
  assert.deepEqual(transitionOf(M.Road, "T3"), { tn: "T3", kind: "edge", edge: 1, from: "Open", to: "Closing" });
  assert.deepEqual(transitionOf(M.Road, "T4"), { tn: "T4", kind: "edge", edge: 3, from: "released", to: "Closed" });
  assert.deepEqual(transitionOf(M.Road, "T27"), { tn: "T27", kind: "edge", edge: 12, from: "Reopening", to: "Fault" });
  // A target may be a choice: T12 ends in boatWaits, where T24 or T25 goes on.
  assert.deepEqual(transitionOf(M.River, "T12"), { tn: "T12", kind: "edge", edge: 5, from: "Passing", to: "boatWaits" });
  assert.deepEqual(transitionOf(M.Span, "T34"), { tn: "T34", kind: "edge", edge: 6, from: "lowered", to: "Revoking" });
});

// Verifies: an internal transition highlights its state's box (Site for grading, Q11).
test("an internal Tn is text inside its states' boxes, every state that has it", () => {
  assert.deepEqual(transitionOf(M.Road, "T1"),
    { tn: "T1", kind: "internal", states: ["Open", "Closing", "Closed", "Reopening", "MinOpen"] });
  assert.deepEqual(transitionOf(M.Road, "T31"), { tn: "T31", kind: "internal", states: ["Closed", "Reopening", "MinOpen"] });
  assert.deepEqual(transitionOf(M.Span, "T30"), { tn: "T30", kind: "internal", states: ["RiverHolds", "Lowering"] });
});

// Verifies: only the diagram that has a Tn shows it (Site for grading, Q11).
test("a Tn another diagram has, a withdrawn one, or a prefix of another is not in the diagram", () => {
  assert.equal(transitionOf(M.River, "T1"), null);
  assert.equal(transitionOf(M.Road, "T21"), null);  // withdrawn (ADR-0009)
  assert.equal(transitionOf(M.Span, "T1"), null);   // T13 to T17 are not T1
  assert.equal(transitionOf(M.Road, "P4"), null);
});

// Verifies: the tab follows the acting controller, a click pins it until unpinned (Site for grading, Q16).
test("the tab follows the acting controller; a pinned tab stays; no actor keeps the tab shown", () => {
  assert.equal(panelTab(null, "Span", "Road"), "Span");
  assert.equal(panelTab("River", "Span", "Road"), "River");
  assert.equal(panelTab(null, null, "River"), "River");
  assert.equal(panelTab(null, null, null), "Road");  // at first, the road controller's
});

// s1_main's captured run: its lines and each line's ids, as capture.py wrote them. A step
// is found by its line's text, so that a recapture that moves the lines keeps these tests.
const S1 = JSON.parse(fs.readFileSync(path.join(__dirname, "runs", "s1_main.json"), "utf8")).runs[0];
const S1_STEPS = machineSteps(M, S1.lines, S1.ids);
const s1Line = (line) => {
  const i = S1.lines.findIndex(([, l]) => l === line);
  assert.ok(i >= 0, "s1_main has the line " + line);
  return i + 1;  // its step
};
const s1Step = (line) => S1_STEPS[s1Line(line)];
// A diagram's view: its lit state, the choice's ways on when the lit state is a choice,
// the line's edges, boxes and Tn labels, and the step of the controller's last line.
const diagram = (lit, more = {}) => ({ lit, choice: null, edges: [], boxes: [], labels: [], said: 0, ...more });

// Verifies: at rest each diagram lights its initial state (Site for grading, Q11).
test("at rest each controller's initial state is lit, and no line acts", () => {
  assert.equal(S1_STEPS.length, S1.lines.length + 1);
  assert.deepEqual(S1_STEPS[0], { actor: null, Road: diagram("Open"), River: diagram("Idle"), Span: diagram("RoadHolds") });
});

// Verifies: a line's Tn lights its edge, its target lit until that controller's next Tn (Site for grading, Q11, Q16).
test("stepping s1_main, a line's Tn lights its edge, and its target stays lit until that controller's next Tn", () => {
  const t9Line = s1Line("In(River, ApproachOccupied)");
  // In(River, ApproachOccupied), T9: Idle --> Waiting.
  const t9 = s1Step("In(River, ApproachOccupied)");
  assert.deepEqual(t9.River, diagram("Waiting", { edges: [1], labels: ["T9: Idle → Waiting"], said: t9Line }));
  assert.equal(t9.actor, "River");
  // Out(River, Request), no Tn: Waiting stays lit, nothing highlighted.
  assert.deepEqual(s1Step("Out(River, Request)").River, diagram("Waiting", { said: s1Line("Out(River, Request)") }));
  // Out(Span, Revoke), T13: the span controller acts, the river keeps Waiting.
  const t13 = s1Step("Out(Span, Revoke)");
  assert.equal(t13.actor, "Span");
  assert.deepEqual(t13.Span, diagram("Revoking", { edges: [1], labels: ["T13: RoadHolds → Revoking"], said: s1Line("Out(Span, Revoke)") }));
  assert.deepEqual(t13.River, diagram("Waiting", { said: s1Line("Out(River, Request)") }));
  assert.deepEqual(t13.Road.lit, "Open");
  // Out(River, Release), T25 out of the choice boatWaits on to Idle: the arrows into
  // boatWaits carry T12 and T20, no event, so only T25's arrow lights.
  assert.deepEqual(s1Step("Out(River, Release)").River,
    diagram("Idle", { edges: [10], labels: ["T25: boatWaits → Idle"], said: s1Line("Out(River, Release)") }));
});

// Verifies: an internal Tn lights the lit state's box (Site for grading, Q11).
test("an internal Tn lights the box of the state that is lit, the state staying lit", () => {
  // In(Road, SpanOccupied), T1, at rest in Open.
  assert.deepEqual(s1Step("In(Road, SpanOccupied)").Road,
    diagram("Open", { boxes: ["Open"], labels: ["T1 inside Open"], said: s1Line("In(Road, SpanOccupied)") }));
  // In(River, SignalRed), T36 inside Passing, entered by T11.
  assert.deepEqual(s1Step("In(River, SignalRed)").River,
    diagram("Passing", { boxes: ["Passing"], labels: ["T36 inside Passing"], said: s1Line("In(River, SignalRed)") }));
});

// Verifies: SPEC.md section 3.3, an arrow into a choice carries the logged event, the
// arrows out of it the ids: a Tn out of a choice lights the event's arrow too (Site for grading, Q11).
test("a Tn out of a choice lights the arrow that carries the event into it, then its own", () => {
  // In(Road, BarriersDown), T4: Closing --> released (BarriersDown, arrow 2), released --> Closed (arrow 3).
  assert.deepEqual(s1Step("In(Road, BarriersDown)").Road,
    diagram("Closed", { edges: [2, 3], labels: ["T4: Closing → released → Closed"], said: s1Line("In(Road, BarriersDown)") }));
  // In(Span, Down), T17: Lowering --> lowered (Down, arrow 5), lowered --> RoadHolds (arrow 7).
  assert.deepEqual(s1Step("In(Span, Down)").Span,
    diagram("RoadHolds", { edges: [5, 7], labels: ["T17: Lowering → lowered → RoadHolds"], said: s1Line("In(Span, Down)") }));
  // In(Road, Timeout), T33: MinOpen --> minOpenEnds (Timeout, arrow 8), minOpenEnds --> Open (arrow 10).
  assert.deepEqual(s1Step("In(Road, Timeout)").Road,
    diagram("Open", { edges: [8, 10], labels: ["T33: MinOpen → minOpenEnds → Open"], said: s1Line("In(Road, Timeout)") }));
});

// Verifies: when the last Tn ends in a choice, the choice is lit, with the ways on that
// SPEC.md's arrows out of it give (Site for grading, Q11).
test("a Tn into a choice lights the choice, with its ways on, until the Tn out of it", () => {
  // In(River, ChannelClear), T12: Passing --> boatWaits, where T24 [waiting] or T25 [not waiting] goes on.
  const t12 = s1Step("In(River, ChannelClear)").River;
  assert.deepEqual(t12, diagram("boatWaits", {
    choice: ["T24 [waiting]", "T25 [not waiting]"], edges: [5], labels: ["T12: Passing → boatWaits"],
    said: s1Line("In(River, ChannelClear)"),
  }));
});

// Verifies: a controller that is not acting keeps its last message, the step it was on (Site for grading, Q16).
test("each controller's last line is kept while others act", () => {
  const revoke = s1Line("Out(Span, Revoke)");
  // Out(Road, Light(Red)) is the road's line; the span's last stays its Revoke.
  const red = s1Step("Out(Road, Light(Red))");
  assert.equal(red.Span.said, revoke);
  assert.equal(red.River.said, s1Line("Out(River, Request)"));
  assert.equal(red.Road.said, s1Line("Out(Road, Light(Red))"));
});

// Verifies: an internal Tn outside the lit state still shows where SPEC.md has it (Site for grading, Q11).
test("an internal Tn whose box is not the lit state's lights every box that has it", () => {
  // T22 with River lit in boatWaits, the choice T12 enters, which has no T22.
  const steps = machineSteps(M, [[0, "In(River, ChannelClear)"], [1, "In(River, ApproachOccupied)"]], [["T12"], ["T22"]]);
  assert.deepEqual(steps[2].River, diagram("boatWaits", {
    choice: ["T24 [waiting]", "T25 [not waiting]"], boxes: ["Waiting", "Entering", "Passing", "Confirming"],
    labels: ["T22 inside Waiting, Entering, Passing, Confirming"], said: 2,
  }));
});

// Verifies: each Tn a line carries is highlighted (Site for grading, Q11).
test("several Tn on one line light each, the last one's target staying lit", () => {
  const steps = machineSteps(M, [[0, "In(Road, BarriersDown)"]], [["T5", "T6"]]);
  assert.deepEqual(steps[1].Road, diagram("Closed", {
    edges: [2, 4, 5], labels: ["T5: Closing → released → WaitingClear", "T6: WaitingClear → Closed"], said: 1,
  }));
});

// Verifies: a Tn lights the diagram that has it, whoever the line names (Site for grading, Q11, Q16).
test("a line with no controller acts for none; its Tn still lights the diagram that has it", () => {
  const steps = machineSteps(M, [[0, "garbled"]], [["T13", "P4"]]);
  assert.equal(steps[1].actor, null);
  assert.deepEqual(steps[1].Span, diagram("Revoking", { edges: [1], labels: ["T13: RoadHolds → Revoking"] }));
});

// Verifies: the panel's tabs are Road, Span and River, in that order (Site for grading, Q16).
test("the controllers, in the panel's order, are said once", () => {
  assert.deepEqual(CONTROLLERS, ["Road", "Span", "River"]);
  assert.equal(actorOf("Out(Span, Revoke)"), "Span");
  assert.equal(actorOf("garbled"), null);
});

// ---- The TLA+ trace's controller panel (Site for grading, Q22): an action's T<n>_ names
// the Tn of SPEC.md's M1 to M3 it is, so the run's rules light the same diagrams. Driven by
// the model traces captured in runs/model/ (site/tlctrace.py).
const { actionIds, actionActor } = require("./source-core.js");

// Verifies: an action's T<n>_ prefixes are its transitions (Site for grading, Q22).
test("an action's T<n>_ prefixes are its Tn, a letter suffix dropped; other actions have none", () => {
  assert.deepEqual(actionIds("T9_RiverApproachIdle"), ["T9"]);
  assert.deepEqual(actionIds("T12_T24_RiverChannelClearWaiting"), ["T12", "T24"]);
  assert.deepEqual(actionIds("T31a_RoadRevokeClosed"), ["T31"]);
  assert.deepEqual(actionIds("T3_BrokenRevokeOpen"), ["T3"]);  // a mutant's action keeps its Tn
  for (const a of ["Init", "BoatArrive", "HwRoadProcess", "RoadFaultIgnore", "T_x", "XT3_y"]) assert.deepEqual(actionIds(a), [], a);
});

// Verifies: the tab follows the controller whose machine has the action's Tn (Site for grading, Q16, Q22).
test("an action acts for the controller whose diagram has its Tn, else the controller its name starts with", () => {
  assert.equal(actionActor(M, "T9_RiverApproachIdle"), "River");
  assert.equal(actionActor(M, "T13_SpanRequestRoadHolds"), "Span");
  assert.equal(actionActor(M, "T3_BrokenRevokeOpen"), "Road");
  assert.equal(actionActor(M, "T31b_RoadRevokeReopening"), "Road");
  assert.equal(actionActor(M, "RoadFaultIgnore"), "Road");
  assert.equal(actionActor(M, "SpanUnexpectedIgnore"), "Span");
  assert.equal(actionActor(M, "RiverIgnore"), "River");
  for (const a of ["Init", "BoatArrive", "HwRoadProcess", "HwSpanFinish", "FaultStutter"]) assert.equal(actionActor(M, a), null, a);
});

const { modelSteps } = require("./source-core.js");
const MODEL_TRACES = Object.fromEntries(["BoatPasses", "SpanFault", "BrokenBarriers"].map((name) =>
  [name, JSON.parse(fs.readFileSync(path.join(__dirname, "runs", "model", name + ".json"), "utf8"))]));
// The step of a trace whose action is `action` (the first such), found by its name so that
// a recapture that moves the steps keeps these tests.
const actionStep = (trace, action) => {
  const i = trace.steps.findIndex((s) => s.action === action);
  assert.ok(i > 0, "the trace has the action " + action);
  return i;
};

// Verifies: a trace's T<n>_ action lights its edge in its controller's tab, by the run's rules (Site for grading, Q11, Q22).
test("stepping BoatPasses, an action's Tn lights its edge, its target lit, the tab its controller's", () => {
  const trace = MODEL_TRACES.BoatPasses, steps = modelSteps(M, trace.steps);
  assert.equal(steps.length, trace.steps.length);  // step 0 is Init, the rest one per action
  assert.deepEqual(steps[0], { actor: null, Road: diagram("Open"), River: diagram("Idle"), Span: diagram("RoadHolds") });
  const t3 = actionStep(trace, "T3_RoadRevokeOpen");
  assert.equal(steps[t3].actor, "Road");
  assert.deepEqual(steps[t3].Road, diagram("Closing", { edges: [1], labels: ["T3: Open → Closing"], said: t3 }));
  // T4 out of the choice released lights the BarriersDown arrow into it too.
  const t4 = actionStep(trace, "T4_RoadBarriersDownClear");
  assert.deepEqual(steps[t4].Road, diagram("Closed", { edges: [2, 3], labels: ["T4: Closing → released → Closed"], said: t4 }));
  // The hardware's action acts for no controller and lights nothing; the targets stay lit.
  const hw = actionStep(trace, "HwBarriersFinish");
  assert.equal(steps[hw].actor, null);
  assert.deepEqual(steps[hw].Road, diagram("Closing", { said: t3 }));
  assert.equal(steps[hw].Span.lit, "Revoking");
});

// Verifies: the lit state the panel derives from the actions' Tn is the model's own state (Site for grading, Q22).
test("in every captured trace of the unchanged model, each lit state is the controller's state variable", () => {
  const vars = { Road: "roadCtrl", Span: "spanCtrl", River: "riverCtrl" };
  for (const [name, trace] of Object.entries(MODEL_TRACES)) {
    if (trace.kind !== "witness") continue;  // a mutant's broken action may go elsewhere
    modelSteps(M, trace.steps).forEach((s, i) => {
      for (const who of CONTROLLERS) assert.equal(s[who].lit, trace.steps[i].state[vars[who]], name + " step " + i + " " + who);
    });
  }
});

const { MODEL_VARS, modelRows } = require("./source-core.js");
const TLA = fs.readFileSync(path.join(__dirname, "..", "model", "LiftBridge.tla"), "utf8");
// A tuple the model defines, as `name == <<a, b, …>>`, its names in order.
const tuple = (name) => new RegExp("^" + name + "\\s*==\\s*<<([^>]*)>>", "m").exec(TLA)[1].split(",").map((s) => s.trim());

// Verifies: each tab shows the model's own variables of that controller, and the hardware it commands (Site for grading, Q22).
test("each controller's variables are the model's roadVars, spanVars or riverVars; the hardware's split by who commands it", () => {
  assert.deepEqual(MODEL_VARS.Road.own, tuple("roadVars"));
  assert.deepEqual(MODEL_VARS.Span.own, tuple("spanVars"));
  assert.deepEqual(MODEL_VARS.River.own, tuple("riverVars"));
  assert.deepEqual(MODEL_VARS.Road.hardware, ["hwRoadLight", "hwBarriers", "hwRoadInbox"]);
  assert.deepEqual(MODEL_VARS.Span.hardware, ["hwSpanPos", "hwSpanInbox"]);
  assert.deepEqual(MODEL_VARS.River.hardware, ["hwBoatSignal", "hwRiverInbox"]);
  assert.deepEqual(CONTROLLERS.flatMap((who) => MODEL_VARS[who].hardware).sort(), tuple("hwVars").sort());
});

// Verifies: a tab lists its controller's variables as TLC printed them, the changed ones marked (Site for grading, Q22).
test("a tab's rows are its variables' values at the step, those the step changed marked", () => {
  const trace = MODEL_TRACES.BoatPasses, t13 = actionStep(trace, "T13_SpanRequestRoadHolds");
  const rows = modelRows("Span", trace.steps[t13].state, trace.steps[t13 - 1].state);
  assert.deepEqual(rows.own.map((r) => r.name), ["spanCtrl", "requested", "spanTimer", "spanInbox"]);
  assert.deepEqual(rows.own[0], { name: "spanCtrl", value: "\"Revoking\"", changed: true });
  assert.deepEqual(rows.own[1], { name: "requested", value: "FALSE", changed: false });
  assert.deepEqual(rows.hardware.map((r) => r.name), ["hwSpanPos", "hwSpanInbox"]);
  // Values print as TLA+ writes them, sequences as tuples; at Init nothing has changed.
  const init = modelRows("Road", trace.steps[0].state, null);
  assert.deepEqual(init.own.find((r) => r.name === "roadInbox"), { name: "roadInbox", value: "<<>>", changed: false });
  assert.ok(init.own.concat(init.hardware).every((r) => !r.changed));
  const t3 = actionStep(trace, "T3_RoadRevokeOpen");
  const road = modelRows("Road", trace.steps[t3].state, trace.steps[t3 - 1].state);
  assert.deepEqual(road.hardware.find((r) => r.name === "hwRoadInbox").value, "<<\"LightRed\", \"BarriersDownCmd\">>");
});

// Verifies: a mutant's broken action still names its Tn, and its controller's tab follows it (Site for grading, Q22).
test("BrokenBarriers' broken T3 lights T3 in the road controller's tab", () => {
  const trace = MODEL_TRACES.BrokenBarriers, steps = modelSteps(M, trace.steps);
  const t3 = actionStep(trace, "T3_BrokenRevokeOpen");
  assert.equal(steps[t3].actor, "Road");
  assert.deepEqual(steps[t3].Road.edges, [1]);
});

const { offMachine } = require("./source-core.js");
const statesOf = (trace) => trace.steps.map((s) => s.state);

// Verifies: a mutant's tab says when the model's state variable is not the lit SPEC.md state (Site for grading, Q11, Q22).
test("BrokenBarriers' broken T3 leaves SPEC.md's machine: the road tab says the model's Closed beside the lit Closing", () => {
  const trace = MODEL_TRACES.BrokenBarriers, views = modelSteps(M, trace.steps), states = statesOf(trace);
  const t3 = actionStep(trace, "T3_BrokenRevokeOpen");
  assert.equal(views[t3].Road.lit, "Closing");  // Q11: the lit state stays T3's target
  assert.equal(offMachine("Road", views, states, t3), "model: Closed — this step leaves SPEC.md's machine");
  assert.equal(offMachine("Road", views, states, t3 + 1), "model: Closed — off SPEC.md's machine since step " + (t3 + 1));
  assert.equal(offMachine("Road", views, states, t3 - 1), null);
  assert.equal(offMachine("Span", views, states, t3), null);
});

// Verifies: the unchanged model never leaves SPEC.md's machine (Site for grading, Q22).
test("in every witness trace, no tab says the model left SPEC.md's machine", () => {
  for (const [name, trace] of Object.entries(MODEL_TRACES)) {
    if (trace.kind !== "witness") continue;
    const views = modelSteps(M, trace.steps), states = statesOf(trace);
    views.forEach((_, i) => {
      for (const who of CONTROLLERS) assert.equal(offMachine(who, views, states, i), null, name + " step " + i + " " + who);
    });
  }
});

// Verifies: the player's impl= names the implementation whose run it plays, Ada's when
// it is missing; an unknown one names none, as an unknown run= does (Site for grading, Q14, Q15).
const { implOf } = require("./source-core.js");

test("impl= names its implementation, and no impl= Ada's", () => {
  const names = ["ada", "java", "rust"];
  assert.equal(implOf(names, "rust"), "rust");
  assert.equal(implOf(names, null), "ada");
  assert.equal(implOf(names, ""), "ada");
});

test("an unknown impl= names no implementation", () => {
  assert.equal(implOf(["ada", "java", "rust"], "Java"), null);
  assert.equal(implOf(["ada", "java", "rust"], "spark"), null);
});

// Verifies: the player's "Compare languages" opens the compare page at its scenario, and
// at its run when there are several (Site for grading, Q15).
const { compareHref } = require("./source-core.js");

test("Compare languages links to the compare page of the scenario, log= kept for one of several runs", () => {
  assert.equal(compareHref("s1_main", "s1_main.actual.txt"), "compare.html?run=s1_main");
  assert.equal(compareHref("s3_give_up_race", "s3_give_up_race.run7.actual.txt"), "compare.html?run=s3_give_up_race&log=run7");
});

// Verifies: the implementation picker keeps the step where it can: the line that matched
// the same expected line in the other language's run, else the same line number, at
// most that run's last line (Site for grading, Q15).
const { stepIn } = require("./source-core.js");

const matched = (...lines) => lines.map((line) => (line === "gap" ? entry({ line: 4, gap: true }) : entry({ line })));
const runWithExpected = (expected) => ({ lines: expected.map((_, i) => [i * 100, "Out(Road, L" + i + ")"]), expected });

test("the rest stays the rest in the other language", () => {
  assert.equal(stepIn(runWithExpected(matched(2, 3)), runWithExpected(matched(2, 3)), 0), 0);
});

test("a line goes to the line that matched the same expected line in the other run", () => {
  const ada = runWithExpected(matched(2, "gap", "gap", 6, 7)), java = runWithExpected(matched(2, "gap", 6, 7));
  assert.equal(stepIn(ada, java, 4), 3);  // expected line 6
  assert.equal(stepIn(java, ada, 4), 5);  // expected line 7
  assert.equal(stepIn(ada, java, 1), 1);
});

test("a line in a gap keeps its number, at most the other run's last line", () => {
  const ada = runWithExpected(matched(2, "gap", "gap", "gap", 6)), java = runWithExpected(matched(2, "gap", 6));
  assert.equal(stepIn(ada, java, 2), 2);
  assert.equal(stepIn(ada, java, 4), 3);
});

test("a line whose expected line the other run never matched keeps its number, at most its last line", () => {
  // Runs that matched different alternatives share no expected line.
  const ada = runWithExpected(matched(2, 3, 4, 5)), rust = runWithExpected(matched(12, 13));
  assert.equal(stepIn(ada, rust, 1), 1);
  assert.equal(stepIn(ada, rust, 4), 2);
});

test("a run with no expected log keeps the line number, at most the other run's last line", () => {
  const live = { lines: [[0, "a"], [5, "b"], [9, "c"]] }, ada = runWithExpected(matched(2, 3));
  assert.equal(stepIn(live, ada, 3), 2);
  assert.equal(stepIn(ada, live, 2), 2);
});

// Verifies: Site for grading, Q10: one sentence for a kind's coverage, on the landing page's
// Tests stop, its coverage list and the trace page's counts alike; its parts let the trace
// page set the count apart.
test("a kind's coverage reads as exercised of total", () => {
  const { coverageLine, coverageParts } = require("./source-core.js");
  const c = { kind: "T", label: "Transitions", exercised: 35, total: 35, verified: 0 };
  assert.equal(coverageLine(c), "Transitions: 35 of 35 exercised by a scenario line");
  assert.deepEqual(coverageParts(c), ["Transitions: ", "35 of 35", " exercised by a scenario line"]);
});

// Verifies: site coverage gaps, Q6: the second count follows the first, said three ways:
// every other id verified, none of them, or some.
test("a kind's coverage says how many of the ids no line exercises are verified otherwise", () => {
  const { coverageLine } = require("./source-core.js");
  const by = " verified by a unit test, a proof or the TLA+ model";
  assert.equal(coverageLine({ label: "Transitions", exercised: 34, total: 35, verified: 1 }),
    "Transitions: 34 of 35 exercised by a scenario line; the other 1" + by);
  assert.equal(coverageLine({ label: "Decisions", exercised: 5, total: 22, verified: 14 }),
    "Decisions: 5 of 22 exercised by a scenario line; of the other 17, 14" + by);
  assert.equal(coverageLine({ label: "Properties", exercised: 10, total: 12, verified: 0 }),
    "Properties: 10 of 12 exercised by a scenario line; the other 2 verified by no unit test, proof or TLA+ model");
  assert.equal(coverageLine({ label: "Properties", exercised: 12, total: 12, verified: 0 }),
    "Properties: 12 of 12 exercised by a scenario line");
});
