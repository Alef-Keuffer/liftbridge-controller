"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S3Race = require("./s3-race-core.js");

const REPO = path.join(__dirname, "..", "..", "..");
const RUNS = path.join(REPO, "site", "runs");
const read = (...parts) => fs.readFileSync(path.join(...parts), "utf8");
const captures = ["", "java", "rust"].map((dir) => JSON.parse(read(RUNS, dir, "s3_give_up_race.json")));
const expected = read(RUNS, "src", "scenarios", "s3_give_up_race.expected.txt");

test("the expected log of S3 has four alternatives, each with its heading and race", () => {
  const alternatives = S3Race.alternatives(expected);
  assert.equal(alternatives.length, 4);
  assert.match(alternatives[0].heading, /^The boat enters first/);
  assert.match(alternatives[1].heading, /^The give-up time ends first, and the boat sees red/);
  assert.match(alternatives[2].heading, /^The give-up time ends first, but the boat passed/);
  assert.match(alternatives[3].heading, /^As the third, but the Timeout comes between/);
  assert.deepEqual(alternatives.map((a) => a.race.map((l) => l.message)), [
    ["Out(River, Signal(Green))", "Out(River, StartTimer(20000))", "In(River, ApproachClear)", "In(River, ChannelOccupied)",
      "Out(River, Signal(Red))", "Out(River, StopTimer)", "In(River, SignalRed)", "In(River, ChannelClear)", "Out(River, Release)"],
    ["Out(River, Signal(Green))", "Out(River, StartTimer(20000))", "In(River, Timeout)", "Out(River, Signal(Red))",
      "In(River, SignalRed)", "Out(River, Request)", "Out(River, Release)"],
    ["Out(River, Signal(Green))", "Out(River, StartTimer(20000))", "In(River, Timeout)", "Out(River, Signal(Red))",
      "In(River, ApproachClear)", "In(River, ChannelOccupied)", "In(River, SignalRed)", "In(River, ChannelClear)", "Out(River, Release)"],
    ["Out(River, Signal(Green))", "Out(River, StartTimer(20000))", "In(River, ApproachClear)", "In(River, Timeout)",
      "Out(River, Signal(Red))", "In(River, ChannelOccupied)", "In(River, SignalRed)", "In(River, ChannelClear)", "Out(River, Release)"],
  ]);
  assert.equal(alternatives[0].race[3].comment, "T11: boat 1 enters the channel");
  assert.equal(alternatives[0].race[0].line, 20);
});

test("at 66a6c80, 29 runs matched alternative 2 and Ada run 8 alone matched 3", () => {
  assert.ok(captures.every((c) => c.sha.startsWith("66a6c80")), "the capture this ticket checks");
  const tally = S3Race.tally(captures, 4);
  assert.deepEqual(tally.map((t) => [t.implementation, t.counts]),
    [["ada", [0, 9, 1, 0]], ["java", [0, 10, 0, 0]], ["rust", [0, 10, 0, 0]]]);
  assert.deepEqual(S3Race.totals(tally), [0, 29, 1, 0]);
  assert.deepEqual(tally.flatMap((t) => t.matched[2].map((file) => [t.implementation, file])),
    [["ada", "s3_give_up_race.run8.actual.txt"]]);
});

test("a cited phrase is found on exactly one line", () => {
  assert.equal(S3Race.lineOf("a\nb c\nd", "b"), 2);
  assert.throws(() => S3Race.lineOf("a\na", "a"), /2 lines hold "a"/);
  assert.throws(() => S3Race.lineOf("a", "z"), /0 lines hold "z"/);
});

test("a run's race window runs from the first green to Release, timed from the green", () => {
  const ada = captures[0];
  const run8 = ada.runs.find((r) => r.file === "s3_give_up_race.run8.actual.txt");
  const window = S3Race.raceWindow(run8);
  assert.deepEqual(window.map((row) => row.message), [
    "Out(River, Signal(Green))", "Out(River, StartTimer(20000))", "In(River, Timeout)", "Out(River, Signal(Red))",
    "In(River, ApproachClear)", "In(River, ChannelOccupied)", "In(River, SignalRed)", "In(River, ChannelClear)", "Out(River, Release)"]);
  assert.equal(window[0].ms, 0);
  assert.equal(window[5].step, 20, "the player's step is the line's 1-based number");
  assert.deepEqual(window[5].ids, ["T19"]);
  assert.ok(window.every((row, i) => i === 0 || row.ms >= window[i - 1].ms));
});
