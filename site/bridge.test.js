"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { REST, snapshots, stillStep, nextFrame, markup } = require("./bridge.js");

const S1 = [
  [45, "In(Road, SpanOccupied)"],
  [5158, "In(Road, SpanClear)"],
  [10060, "In(River, ApproachOccupied)"],
  [10100, "Out(Span, Motor(Raise))"],
  [30100, "In(Span, Raised)"],
  [30200, "Out(River, Signal(Green))"],
];

test("a run's snapshots start at rest and follow each command and sensor report", () => {
  const snaps = snapshots(S1);
  assert.equal(snaps.length, S1.length + 1);
  assert.deepEqual(snaps[0], REST);
  assert.equal(snaps[1].car, "occupied");
  assert.equal(snaps[2].car, "clear");
  assert.equal(snaps[4].span, "rising");
  assert.equal(snaps[5].span, "raised");
  assert.equal(snaps[6].boatSignal, "green");
  assert.equal(snaps[6].approach, "occupied");
});

test("a line that says nothing of the bridge keeps the state, and names its sender", () => {
  const [, s] = snapshots([[7, "Out(Road, Granted)"]]);
  assert.equal(s.span, "down");
  assert.deepEqual([s.ms, s.line, s.dir, s.actor, s.payload], [7, "Out(Road, Granted)", "Out", "Road", "Granted"]);
});

// Site for grading, Q24
test("the still opener is the first step with the span raised, else the rest", () => {
  assert.equal(stillStep(snapshots(S1)), 5);
  assert.equal(stillStep(snapshots(S1.slice(0, 3))), 0);
});

// Site for grading, Q24
test("the opener waits each gap at 16x and loops back to rest after a pause", () => {
  const snaps = snapshots(S1);
  assert.deepEqual(nextFrame(snaps, 0, 16), { to: 1, wait: 45 / 16, label: "" });
  assert.deepEqual(nextFrame(snaps, 3, 16), { to: 4, wait: 40 / 16, label: "" });
  assert.deepEqual(nextFrame(snaps, 4, 16), { to: 5, wait: 1250, label: "" });
  assert.deepEqual(nextFrame(snaps, 6, 16), { to: 0, wait: 3000, label: "" });
});

test("the drawing's markup carries every part the state shows", () => {
  const svg = markup();
  for (const id of ["spanBody", "spanShadow", "spanWord", "barrierArm", "roadLamp", "signalLamp", "car", "approachBoat", "channelBoat", "alarmMark"]) {
    assert.match(svg, new RegExp('id="' + id + '"'), id);
  }
  assert.match(svg, /^<svg class="bridge"[^>]* role="img"/);
});

// Site for grading, Q24
test("the drawing's title is its tooltip and names it", () => {
  const svg = markup();
  assert.match(svg, /^<svg[^>]* aria-labelledby="bridgeTitle"[^>]*><title id="bridgeTitle">Lift bridge, top view, cars from the left, boats from below<\/title>/);
});
