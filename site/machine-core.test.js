// Tests of the controller panel's pure part (Site for grading, Q3, Q11, Q16), driven by
// SPEC.md's own state machines M1 to M3. Run with `node --test 'site/*.test.js'`.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { stateMachines } = require("./source-core.js");

const SPEC = fs.readFileSync(path.join(__dirname, "..", "SPEC.md"), "utf8");

test("SPEC.md's three controller diagrams are found by their composite state", () => {
  const m = stateMachines(SPEC);
  assert.deepEqual(Object.keys(m).sort(), ["River", "Road", "Span"]);
  assert.match(m.Road, /^stateDiagram-v2\n/);
  assert.match(m.Road, /state RoadController \{/);
  assert.match(m.River, /Idle --> Waiting: T9 ApproachOccupied/);
  assert.match(m.Span, /RoadHolds --> Revoking: T13 Request \/ Revoke/);
  assert.doesNotMatch(m.Span, /```/);
});

const { transitionOf } = require("./source-core.js");
const M = stateMachines(SPEC);

test("a Tn on an edge is that edge: its index among the diagram's arrows, its source and target", () => {
  // Road: [*] --> Open is arrow 0, Open --> Closing (T3) arrow 1.
  assert.deepEqual(transitionOf(M.Road, "T3"), { tn: "T3", kind: "edge", edge: 1, from: "Open", to: "Closing" });
  assert.deepEqual(transitionOf(M.Road, "T4"), { tn: "T4", kind: "edge", edge: 3, from: "released", to: "Closed" });
  assert.deepEqual(transitionOf(M.Road, "T27"), { tn: "T27", kind: "edge", edge: 12, from: "Reopening", to: "Fault" });
  // A target may be a choice: T12 ends in boatWaits, where T24 or T25 goes on.
  assert.deepEqual(transitionOf(M.River, "T12"), { tn: "T12", kind: "edge", edge: 5, from: "Passing", to: "boatWaits" });
  assert.deepEqual(transitionOf(M.Span, "T34"), { tn: "T34", kind: "edge", edge: 6, from: "lowered", to: "Revoking" });
});

test("an internal Tn is text inside its states' boxes, every state that has it", () => {
  assert.deepEqual(transitionOf(M.Road, "T1"),
    { tn: "T1", kind: "internal", states: ["Open", "Closing", "Closed", "Reopening", "MinOpen"] });
  assert.deepEqual(transitionOf(M.Road, "T31"), { tn: "T31", kind: "internal", states: ["Closed", "Reopening", "MinOpen"] });
  assert.deepEqual(transitionOf(M.Span, "T30"), { tn: "T30", kind: "internal", states: ["RiverHolds", "Lowering"] });
});

test("a Tn another diagram has, a withdrawn one, or a prefix of another is not in the diagram", () => {
  assert.equal(transitionOf(M.River, "T1"), null);
  assert.equal(transitionOf(M.Road, "T21"), null);  // withdrawn (ADR-0009)
  assert.equal(transitionOf(M.Span, "T1"), null);   // T13 to T17 are not T1
  assert.equal(transitionOf(M.Road, "P4"), null);
});

const { panelTab } = require("./source-core.js");

test("the tab follows the acting controller; a pinned tab stays; no actor keeps the tab shown", () => {
  assert.equal(panelTab(null, "Span", "Road"), "Span");
  assert.equal(panelTab("River", "Span", "Road"), "River");
  assert.equal(panelTab(null, null, "River"), "River");
  assert.equal(panelTab(null, null, null), "Road");  // at first, the road controller's
});

const { machineSteps } = require("./source-core.js");
// s1_main's captured run: its lines and each line's ids, as capture.py wrote them.
const S1 = JSON.parse(fs.readFileSync(path.join(__dirname, "runs", "s1_main.json"), "utf8")).runs[0];
const quiet = (lit) => ({ lit, edges: [], boxes: [] });

test("at rest each controller's initial state is lit, and no line acts", () => {
  const steps = machineSteps(M, S1.lines, S1.ids);
  assert.equal(steps.length, S1.lines.length + 1);
  assert.deepEqual(steps[0], { actor: null, Road: quiet("Open"), River: quiet("Idle"), Span: quiet("RoadHolds") });
});

test("stepping s1_main, a line's Tn lights its edge, and its target stays lit until that controller's next Tn", () => {
  const steps = machineSteps(M, S1.lines, S1.ids);
  // Line 3, In(River, ApproachOccupied), T9: Idle --> Waiting.
  assert.equal(S1.lines[2][1], "In(River, ApproachOccupied)");
  assert.deepEqual(steps[3].River, { lit: "Waiting", edges: [1], boxes: [] });
  assert.equal(steps[3].actor, "River");
  // Line 4, Out(River, Request), no Tn: Waiting stays lit, nothing highlighted.
  assert.deepEqual(steps[4].River, quiet("Waiting"));
  // Line 5, Out(Span, Revoke), T13: the span controller acts, the river keeps Waiting.
  assert.equal(steps[5].actor, "Span");
  assert.deepEqual(steps[5].Span, { lit: "Revoking", edges: [1], boxes: [] });
  assert.deepEqual(steps[5].River, quiet("Waiting"));
  assert.deepEqual(steps[5].Road, quiet("Open"));
  // Line 24, In(River, ChannelClear), T12 into the choice; line 25, Out(River, Release), T25 on to Idle.
  assert.deepEqual(steps[24].River, { lit: "boatWaits", edges: [5], boxes: [] });
  assert.deepEqual(steps[25].River, { lit: "Idle", edges: [10], boxes: [] });
  // The last line, In(Road, Timeout), T33: minOpenEnds --> Open.
  assert.deepEqual(steps[37].Road, { lit: "Open", edges: [10], boxes: [] });
});

test("an internal Tn lights the box of the state that is lit, the state staying lit", () => {
  const steps = machineSteps(M, S1.lines, S1.ids);
  // Line 1, In(Road, SpanOccupied), T1, at rest in Open.
  assert.deepEqual(steps[1].Road, { lit: "Open", edges: [], boxes: ["Open"] });
  // Line 23, In(River, SignalRed), T36 inside Passing, entered by T11 on line 20.
  assert.deepEqual(steps[23].River, { lit: "Passing", edges: [], boxes: ["Passing"] });
});

test("an internal Tn whose box is not the lit state's lights every box that has it", () => {
  // T22 with River lit in boatWaits, the choice T12 enters, which has no T22.
  const steps = machineSteps(M, [[0, "In(River, ChannelClear)"], [1, "In(River, ApproachOccupied)"]], [["T12"], ["T22"]]);
  assert.deepEqual(steps[2].River,
    { lit: "boatWaits", edges: [], boxes: ["Waiting", "Entering", "Passing", "Confirming"] });
});

test("several Tn on one line light each, the last one's target staying lit", () => {
  const steps = machineSteps(M, [[0, "In(Road, BarriersDown)"]], [["T5", "T6"]]);
  assert.deepEqual(steps[1].Road, { lit: "Closed", edges: [4, 5], boxes: [] });
});

test("a line with no controller acts for none; its Tn still lights the diagram that has it", () => {
  const steps = machineSteps(M, [[0, "garbled"]], [["T13", "P4"]]);
  assert.equal(steps[1].actor, null);
  assert.deepEqual(steps[1].Span, { lit: "Revoking", edges: [1], boxes: [] });
});
