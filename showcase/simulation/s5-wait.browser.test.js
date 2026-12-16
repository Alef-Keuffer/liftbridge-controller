"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, SITE, READY, staticSite, skip, sendKey } = require("../build/harness.js");
const Wait = require("./s5-wait/s5-wait-core.js");

const capture = dir => JSON.parse(fs.readFileSync(path.join(SITE, "runs", dir, "s5_car_stays.json"), "utf8")).runs[0];

// Verifies: S5, A1, AS4, P4
test("S5 wait figures come from the captured Java run", () => {
  const run = capture("java");
  const { from, to } = Wait.stretch(run);
  assert.deepEqual(run.lines.slice(from, to + 1).map(([, line]) => line), [
    "In(Road, BarriersDown)", "Out(Road, StopTimer)", "In(Road, SpanClear)",
    "Out(Road, Release)", "Out(Span, Motor(Raise))"]);
  assert.equal(Wait.carStay(run), 40030 - 5);
  assert.equal(Wait.boatWait(run), 55036 - 5002);
  assert.ok(Wait.carStay(run) > Wait.CROSSING_TIME && Wait.boatWait(run) > Wait.BOAT_WAIT_LIMIT);
});

// Verifies: P1
test("P1's clauses read from the scene at each step", () => {
  assert.deepEqual(Wait.p1Clauses({ span: "down", roadLight: "red", barriers: "down", car: "occupied" }).map(c => c.holds),
    [true, true, false]);
  assert.equal(Wait.p1Applies({ span: "down" }), false);
  assert.equal(Wait.p1Applies({ span: "rising" }), true);
});

// Verifies: S5, P1, T5, T6, T14, D11, A1
test("S5 wait steps from BarriersDown to Motor(Raise) offline, inspects source, and continues in the full player", { skip, timeout: 300000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "simulation/s5-wait/index.html?impl=java");
  await browser.until("document.querySelector('#step:enabled')", "S5 wait ready");
  const SEEN = `(() => {
    const text = id => document.getElementById(id).textContent;
    return { event: text('event'), transition: text('transition'), indications: text('indications'),
      expected: text('expected'), verifies: text('verifies'), p1: text('p1State'),
      clauses: [...document.querySelectorAll('#p1 li')].map(li => li.className),
      step: !document.getElementById('step').disabled };
  })()`;
  const seen = [await browser.evalOrNull(SEEN)];
  while (seen.at(-1).step) {
    await browser.evalOrNull("document.getElementById('step').click()");
    seen.push(await browser.evalOrNull(SEEN));
  }
  assert.deepEqual(seen.map(s => s.event), ["In(Road, BarriersDown)", "Out(Road, StopTimer)",
    "In(Road, SpanClear)", "Out(Road, Release)", "Out(Span, Motor(Raise))"]);
  assert.deepEqual(seen.map(s => s.transition), ["T5", "T5", "T6", "T6", "T14"]);
  assert.deepEqual(seen.map(s => s.expected.match(/expected line (\d+)/)[1]), ["17", "18", "19", "20", "21"]);
  assert.match(seen[0].indications, /Barrier down · Span down .*Car on span/);
  assert.deepEqual(seen[0].clauses, ["holds", "holds", "fails"]);
  assert.match(seen[0].p1, /span is down/);
  assert.match(seen[3].verifies, /line 7: # Verifies: A1, .*D11/);
  assert.deepEqual(seen[4].clauses, ["holds", "holds", "holds"]);
  assert.match(seen[4].indications, /Span rising/);
  assert.match(seen[4].p1, /applies/);

  const rows = await browser.evalOrNull("[...document.querySelectorAll('#languages tbody tr')].map(tr => tr.innerText)");
  assert.equal(rows.length, 3);
  for (const row of rows) assert.match(row, /tracecheck ✓[\s\S]*safetycheck ✓/);
  assert.match(await browser.evalOrNull("document.getElementById('why').textContent"), /40\.0 s[\s\S]*CROSSING_TIME[\s\S]*50\.0 s/);

  await browser.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 1, mobile: false }, browser.session);
  assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), "no horizontal scroll at 360 px");
  await browser.evalOrNull("document.getElementById('reset').click(); document.getElementById('step').click(); document.getElementById('play').click()");
  assert.equal(await browser.evalOrNull("document.getElementById('play').textContent"), "Pause");
  await browser.evalOrNull("document.getElementById('inspect').click()");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "source inspector open");
  assert.equal(await browser.evalOrNull("document.getElementById('play').textContent"), "Play");
  const event = await browser.evalOrNull("document.getElementById('event').textContent");
  const line = await browser.evalOrNull("document.querySelector('.src-where').textContent");
  assert.match(line, /^scenarios\/s5_car_stays\.expected\.txt:(17|18)$/);
  await sendKey(browser, "Escape", 27);
  await browser.until("document.querySelector('.src-drawer')?.hidden === true", "back to the stretch");
  assert.equal(await browser.evalOrNull("document.getElementById('event').textContent"), event);

  const step = await browser.evalOrNull("location.hash.match(/step=(\\d+)/)[1]");
  const run = capture("java");
  assert.equal(run.lines[step - 1][1], event);
  const full = await browser.evalOrNull("document.getElementById('full').href");
  assert.match(full, new RegExp("site/player\\.html\\?run=s5_car_stays&impl=java#step=" + step + "$"));
  await browser.go(full);
  await browser.until(READY.player, "full player ready");
  assert.match(await browser.evalOrNull("document.getElementById('stepcount').textContent"), new RegExp("^" + step + "\\b"));
  assert.ok((await browser.evalOrNull("document.querySelector('#log .current').textContent")).includes(event));
  await browser.send("Fetch.disable", {}, browser.session);
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
