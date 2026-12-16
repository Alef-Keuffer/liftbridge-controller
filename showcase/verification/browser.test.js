"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, SITE, staticSite, skip } = require("../build/harness.js");

const modelCapture = (file) => JSON.parse(fs.readFileSync(path.join(SITE, "runs", file), "utf8"));
const MODEL_SHOWN = `(() => {
  const get = id => document.getElementById(id);
  return { demo: get('demoPick').value, kind: get('kind').textContent, count: get('count').textContent,
    action: get('action').textContent, indications: get('indications').textContent,
    changes: get('changes').textContent, verdict: get('verdict').hidden ? null : get('verdict').textContent,
    controllers: [...document.querySelectorAll('#controllers h3')].map(h => h.textContent) };
})()`;

// Verifies: P1, J2
test("Model checking steps through TLC witnesses and the BrokenBarriers counterexample offline", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  const run = modelCapture("model.json");
  const catalog = modelCapture("model/index.json");
  const ready = "document.querySelector('#step')?.disabled === false";
  const escape = async () => {
    for (const type of ["keyDown", "keyUp"]) {
      await browser.send("Input.dispatchKeyEvent", { type, key: "Escape", windowsVirtualKeyCode: 27 }, browser.session);
    }
    await browser.until("document.querySelector('.src-drawer')?.hidden === true", "return from the source");
  };

  await browser.go(base + "verification/model.html");
  await browser.until(ready, "the first demo");
  const listed = await browser.evalOrNull(`({
    stats: [...document.querySelectorAll('#stats dt')].map(d => d.textContent + ': ' + d.nextElementSibling.textContent),
    invariants: [...document.querySelectorAll('#invariants a')].map(a => [a.textContent, a.href]),
    properties: [...document.querySelectorAll('#properties a')].map(a => a.textContent),
    revision: document.getElementById('modelRevision').textContent,
    trace: document.getElementById('traceRevision').textContent,
    demos: [...document.getElementById('demoPick').options].map(o => o.value) })`);
  assert.ok(listed.stats.includes("Distinct states: " + run.distinct.toLocaleString("en-GB")), listed.stats.join());
  assert.ok(listed.stats.includes("Verdict: No error found"));
  assert.deepEqual(listed.invariants.map(([name]) => name), run.invariants.map((i) => i.name));
  assert.deepEqual(listed.properties, run.properties.map((p) => p.name));
  for (const [name, href] of listed.invariants) {
    assert.ok(href.includes("/blob/" + run.sha + "/model/LiftBridge.tla#L"), name);
  }
  assert.match(listed.revision, new RegExp(run.date + " .*" + run.sha.slice(0, 7)));
  assert.match(listed.trace, new RegExp(catalog.sha.slice(0, 7)));
  assert.deepEqual(listed.demos, catalog.demos.map((d) => d.demo));
  assert.equal(await browser.evalOrNull("document.querySelector('header [aria-current]')?.textContent"), "Verification");
  for (const [width, height] of [[360, 740], [390, 844], [1366, 650], [1366, 768], [1440, 900], [1920, 1080]]) {
    await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);
    assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), "overflow at " + width);
  }

  await browser.evalOrNull("[...document.querySelectorAll('#invariants a')].find(a => a.textContent === 'Inv_Phys_P1').click()");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "Inv_Phys_P1 source");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "model/LiftBridge.tla:" +
    run.invariants.find((i) => i.name === "Inv_Phys_P1").line);
  await escape();

  for (const demo of catalog.demos) {
    const trace = modelCapture("model/" + demo.demo + ".json");
    await browser.go(base + "verification/model.html?demo=" + demo.demo);
    await browser.until(ready, demo.demo);
    const seen = await browser.evalOrNull(`(() => {
      const seen = [];
      document.getElementById('reset').click();
      for (;;) {
        seen.push(${MODEL_SHOWN});
        if (document.getElementById('step').disabled) return seen;
        document.getElementById('step').click();
      }
    })()`);
    const last = trace.steps.length - 1;
    assert.equal(seen.length, trace.steps.length, demo.demo);
    assert.deepEqual(seen.map((s) => s.action), trace.steps.map((s) => s.action), demo.demo);
    assert.equal(seen.at(-1).count, last + " / " + last);
    assert.deepEqual(seen[0].controllers, ["Road", "River", "Span"]);
    const verdict = demo.kind === "mutant" ? " fails at step " + last : " breaks at step " + last + ": the unchanged model reaches this behaviour";
    assert.deepEqual(seen.map((s) => s.verdict), [...Array(last).fill(null), demo.invariant + verdict], demo.demo);
    assert.match(seen[0].kind, demo.kind === "mutant" ? /Mutant model/ : /Witness .*unchanged model/, demo.demo);
    if (demo.demo === "BoatPasses") {
      assert.match(seen.at(-1).indications, /Span raised · Boat signal green · Boat in channel/);
    }
    if (demo.demo === "SpanFault") {
      assert.match(seen.at(-1).changes, /spanCtrl "Raising" → "Fault"/);
      assert.match(seen.at(-1).indications, /Span down/);
    }
    if (demo.demo === "BrokenBarriers") {
      const broken = seen.findIndex((s) => s.action === "T3_BrokenRevokeOpen");
      assert.match(seen[broken].kind, /Mutated action/);
      assert.match(seen[broken].changes, /spanInbox <<>> → <<"ReleaseRoad">>/);
      assert.match(seen[broken].indications, /Road green · Barrier up · Span down/);
      assert.match(seen.at(-1).indications, /Road green · Barrier up · Span rising/);
      assert.match(seen.at(-1).changes, /hwSpanPos "Down" → "Raising"/);
    }
  }

  await browser.go(base + "verification/model.html?demo=BrokenBarriers#step=4");
  await browser.until(ready + " && document.getElementById('count').textContent === '4 / 6'", "the bookmarked step");
  const actionHref = await browser.evalOrNull("document.querySelector('#action a').href");
  assert.ok(actionHref.includes("/blob/" + catalog.sha + "/model/demos/BrokenBarriers.tla#L15"), actionHref);
  await browser.evalOrNull("document.querySelector('#action a').click()");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "the mutated action's source");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "model/demos/BrokenBarriers.tla:15");
  assert.match(await browser.evalOrNull("location.hash"), /step=4/);
  await escape();
  assert.deepEqual(await browser.evalOrNull("[document.getElementById('demoPick').value, document.getElementById('count').textContent, document.activeElement.textContent]"),
    ["BrokenBarriers", "4 / 6", "T3_BrokenRevokeOpen"]);
  await browser.go(base + "verification/model.html?demo=BrokenBarriers#step=4");
  await browser.until(ready + " && document.getElementById('count').textContent === '4 / 6'", "the same step on reload");
  assert.equal(await browser.evalOrNull("!!document.querySelector('.src-drawer:not([hidden])')"), false);
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
