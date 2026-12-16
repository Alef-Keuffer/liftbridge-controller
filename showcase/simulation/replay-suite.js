"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, SITE, staticSite, skip } = require("../build/harness.js");

const indicationsOf = (s) => ["Road " + s.roadLight, "Barrier " + s.barriers.replace("-", " "),
  "Span " + s.span, "Boat signal " + s.boatSignal]
  .concat(s.car === "occupied" ? ["Car on span"] : [], s.approach === "occupied" ? ["Boat at approach"] : [],
    s.channel === "occupied" ? ["Boat in channel"] : [], s.alarm ? ["Alarm"] : []).join(" · ");
const runsOf = (dir) => JSON.parse(fs.readFileSync(path.join(SITE, "runs", dir, "index.json"), "utf8")).scenarios
  .map(({ name }) => JSON.parse(fs.readFileSync(path.join(SITE, "runs", dir, name + ".json"), "utf8")));
const SIMULATED = `(() => {
  const get = id => document.getElementById(id);
  const rect = el => el.getBoundingClientRect();
  get('reset').click();
  const start = rect(get('step'));
  const seen = [get('indications').textContent];
  const unsteady = [];
  while (!get('step').disabled) {
    get('step').click();
    seen.push(get('indications').textContent);
    const step = rect(get('step')), row = rect(get('log').querySelector('[aria-current]')), log = rect(get('log'));
    if (step.x !== start.x || step.y !== start.y || row.top < log.top || row.bottom > log.bottom || scrollY) unsteady.push(seen.length - 1);
  }
  return { seen, unsteady, heading: document.querySelector('h1').textContent, event: get('event').textContent, count: get('count').textContent,
    verdicts: [...document.querySelectorAll('#verdicts .verdict')].map(v => v.className.split(' ').pop() + ': ' + v.textContent) };
})()`;

// Defines the test that replays every captured run of one implementation (its
// name in site/runs/summary.json) in the offline build, at three screen sizes.
module.exports = function replayEveryRun(language) {
  test(`Simulation replays every captured ${language} run offline from commands and sensor reports`, { skip, timeout: 600000 }, async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
    const { browser, base } = await staticSite(t, root);
    browser.allowedOrigin = new URL(base).origin;
    browser.blocked = [];
    await browser.send("Fetch.enable", {}, browser.session);
    const Bridge = require("../../site/bridge.js");
    const SourceCore = require("../../site/source-core.js");
    const summary = JSON.parse(fs.readFileSync(path.join(SITE, "runs/summary.json"), "utf8"));
    const impl = summary.implementations.find((i) => i.name === language);
    assert.ok(impl, language + " in site/runs/summary.json");
    for (const { name } of summary.implementations) {
      assert.ok(fs.existsSync(path.join(__dirname, "replay-" + name + ".browser.test.js")), name + " has a replay test file");
    }
    const SIZES = [[1366, 768], [360, 740], [1440, 900]];
    let played = 0;
    for (const [width, height] of SIZES) {
      await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);
      for (const data of runsOf(impl.dir)) {
        for (const run of data.runs) {
          const log = SourceCore.runLabel(data.name, run.file);
          const url = "simulation/index.html?run=" + data.name + "&impl=" + impl.name + (log ? "&log=" + log : "");
          await browser.go(base + url);
          await browser.until("document.querySelector('#play:enabled')", url);
          const got = await browser.evalOrNull(SIMULATED);
          const states = Bridge.snapshots(run.lines);
          const where = url + " at " + width + "×" + height;
          assert.deepEqual(got.seen, states.map(indicationsOf), where);
          assert.deepEqual(got.unsteady, [], where);
          assert.equal(got.count, run.lines.length + " / " + run.lines.length, url);
          assert.match(got.heading, new RegExp("^" + data.name.split("_")[0].toUpperCase() + "  [A-Z]"), url);
          assert.equal(got.event, run.lines.at(-1)[1], url);
          assert.deepEqual(got.verdicts, SourceCore.runVerdict(run, data.alternatives).checks
            .map((c) => (c.pass ? "pass" : "fail") + ": " + c.short), url);
          if (data.name === "s14_span_stuck_raising") {
            assert.match(got.seen.at(-1), /Span rising .*Alarm$/, url);
            assert.ok(!got.seen.some((s) => s.includes("Span raised")), url);
          }
          assert.deepEqual(browser.errors, [], url);
          played++;
        }
      }
    }
    assert.equal(played, SIZES.length * impl.runs);
    assert.deepEqual(browser.blocked, []);
  });
};
