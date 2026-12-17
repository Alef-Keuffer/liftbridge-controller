"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, SITE, staticSite, skip, chooseTheme, sendKey } = require("../build/harness.js");

const modelCapture = (file) => JSON.parse(fs.readFileSync(path.join(SITE, "runs", file), "utf8"));
const capturedLines = (file) => fs.readFileSync(path.join(SITE, "runs", "src", file), "utf8").split("\n");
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

const METHODS = ["expected", "safety", "unit", "tlc", "proof", "review"];
const FORCED = ["channel", "light", "signal", "T19", "T35"];

async function offlineSite(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-methods-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  return { browser, base };
}

// Verifies: D10, D22, P11, T19, T35
test("Verification methods connect TEST criteria 1-4 to captured results and keep the selected method through inspection", { skip }, async t => {
  const { browser, base } = await offlineSite(t);
  const summary = modelCapture("summary.json");
  const run = modelCapture("model.json");
  const testLines = capturedLines("TEST.md");
  const specLines = capturedLines("SPEC.md");
  const ready = "document.body.dataset.ready === 'true'";
  const selected = "document.querySelector('.method[aria-current=true]')?.id";

  await browser.go(base + "verification/index.html?method=tlc");
  await browser.until(ready, "the methods page");
  assert.equal(await browser.evalOrNull(selected), "tlc");
  assert.equal(await browser.evalOrNull("document.querySelector('header [aria-current]')?.textContent"), "Verification");

  const page = await browser.evalOrNull(`({
    methods: [...document.querySelectorAll('.method')].map(m => ({ id: m.id,
      fields: [...m.querySelectorAll('dt')].map(d => d.textContent),
      criteria: m.dataset.criteria, result: m.querySelector('[data-result]').textContent })),
    criteria: [...document.querySelectorAll('#criteria tbody tr')].map(r => ({
      cite: r.querySelector('.cite').textContent, name: r.querySelector('th').textContent,
      methods: [...r.querySelectorAll('[data-select]')].map(b => b.dataset.select) })),
    cards: [...document.querySelectorAll('#gaps .card')].map(c => [c.dataset.id, c.querySelector('.cite').textContent]),
    forced: [...document.querySelectorAll('#forced tbody tr')].map(r => ({ id: r.dataset.check,
      cells: [...r.querySelectorAll('td a')].map(a => [a.textContent, a.dataset.find]) })),
    s3: [...document.querySelectorAll('#s3 tbody tr')].map(r => [...r.children].map(c => c.textContent)),
    links: [...document.querySelectorAll('main a[href]')].map(a => a.getAttribute('href')),
    evidence: [...document.querySelectorAll('#review a.process')].map(a => a.getAttribute('href')) })`);

  assert.deepEqual(page.methods.map(m => m.id), METHODS);
  for (const m of page.methods) {
    assert.deepEqual(m.fields, ["Scope", "Assumptions", "Limits", "Result at capture", "Evidence"], m.id);
  }
  for (const impl of summary.implementations) {
    const name = { ada: "Ada", java: "Java", rust: "Rust" }[impl.name];
    assert.match(page.methods[0].result, new RegExp(name + " " + impl.scenarios.tracecheck + " / " + impl.scenarios.total));
    assert.match(page.methods[1].result, new RegExp(name + " " + impl.scenarios.safetycheck + " / " + impl.scenarios.total));
  }
  assert.match(page.methods[3].result, new RegExp(run.distinct.toLocaleString("en-GB") + " distinct states"));
  assert.match(page.methods[3].result, new RegExp(run.sha.slice(0, 7)));
  assert.match(page.methods[4].result, /alr test/);
  assert.equal(page.evidence.length, 4, "the review method cites its process evidence");
  for (const href of page.evidence) {
    const [, file, line] = /\/blob\/[0-9a-f]{40}\/(.+)\?plain=1#L(\d+)$/.exec(href);
    const [, sha] = /\/blob\/([0-9a-f]{40})\//.exec(href);
    const text = execFileSync("git", ["show", sha + ":" + file], { cwd: REPO, encoding: "utf8" }).split("\n")[line - 1];
    assert.match(text, /criterion 4/i, href);
  }

  assert.deepEqual(page.criteria.map(c => c.name), ["1 Coverage", "2 Requirements verification", "3 Concurrency", "4 Design conformance"]);
  page.criteria.forEach((c, i) => {
    assert.ok(testLines[Number(c.cite.split(":")[1]) - 1].startsWith((i + 1) + ". **"), c.cite);
    for (const method of c.methods) {
      assert.ok(page.methods.find(m => m.id === method).criteria.split(" ").includes(String(i + 1)), method + " serves " + (i + 1));
    }
  });
  assert.deepEqual(page.cards.map(([id]) => id), ["D10", "D22", "P11"]);
  for (const [id, cite] of page.cards) assert.ok(specLines[Number(cite.split(":")[1]) - 1].startsWith("| " + id + " |"), cite);

  assert.deepEqual(page.forced.map(r => r.id), FORCED);
  for (const row of page.forced) {
    assert.equal(row.cells.length, 3, row.id + " in every language");
    for (const [where, name] of row.cells) {
      const [file, line] = where.split(":");
      assert.ok(capturedLines(file)[Number(line) - 1].includes(name), where + " holds " + name);
    }
  }
  const s3 = ["", "java/", "rust/"].map(dir => modelCapture(dir + "s3_give_up_race.json").runs.map(r => r.tracecheck.matched));
  assert.deepEqual(page.s3.map(r => r.slice(1).map(Number)), [1, 2, 3, 4].map(alt => s3.map(runs => runs.filter(m => m === alt).length)));
  for (const href of ["../compare/index.html?run=s3_give_up_race&ada=run8", "model.html?demo=BrokenBarriers",
    "model.html", "../traceability/index.html#q=T19%20T35"]) {
    assert.ok(page.links.includes(href), href);
  }

  const escape = async () => {
    await sendKey(browser, "Escape", 27);
    await browser.until("document.querySelector('.src-drawer')?.hidden === true", "return from the source");
  };
  const t19 = "document.querySelector('#forced tr[data-check=T19] a')";
  await browser.evalOrNull(t19 + ".click()");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "the Ada T19 test");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), page.forced[3].cells[0][0]);
  assert.equal(await browser.evalOrNull("document.querySelector('.src-rev').textContent"), "Capture " + summary.date + " · " + summary.sha.slice(0, 7));
  await escape();
  assert.equal(await browser.evalOrNull(t19 + " === document.activeElement"), true, "focus returns to the opened test");
  assert.equal(await browser.evalOrNull(selected), "unit", "inspecting a unit test selects its method");

  await browser.evalOrNull("document.querySelector('#review [data-src]').click()");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-md .src-on')", "TEST.md criterion 4");
  assert.equal(await browser.evalOrNull(selected), "review");
  await browser.evalOrNull("history.back()");
  await browser.until("document.querySelector('.src-drawer')?.hidden === true", "Back closes the inspector");
  assert.equal(await browser.evalOrNull("document.activeElement === document.querySelector('#review [data-src]')"), true);
  assert.deepEqual(await browser.evalOrNull(`[${selected}, new URLSearchParams(location.search).get('method')]`), ["review", "review"]);

  await browser.evalOrNull("document.querySelector('#criteria [data-select=safety]').click()");
  assert.deepEqual(await browser.evalOrNull(`[${selected}, document.activeElement.id]`), ["safety", "safety"]);
  await browser.go(base + "verification/index.html?method=safety");
  await browser.until(ready, "the reloaded page");
  assert.equal(await browser.evalOrNull(selected), "safety");
  assert.equal(await browser.evalOrNull("!!document.querySelector('.src-drawer:not([hidden])')"), false);

  for (const theme of ["light", "dark"]) {
    await chooseTheme(browser, theme);
    for (const [width, height] of [[360, 740], [1366, 768], [1920, 1080]]) {
      await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);
      assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), "overflow at " + width + " " + theme);
    }
  }
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});

// Site polish, defect 13
test("The model page loads its run and catalog before its load event, once each", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  await browser.send("Network.enable", {}, browser.session);
  await browser.send("Page.enable", {}, browser.session);
  await browser.go("about:blank");
  const seen = [];
  const urls = new Map();
  let page = "";
  browser.on((method, params) => {
    if (method === "Network.requestWillBeSent") urls.set(params.requestId, params.request.url);
    if (method === "Network.loadingFinished" && /\/runs\/model(\/index)?\.json$/.test(urls.get(params.requestId))) {
      seen.push(urls.get(params.requestId).replace(/^.*\/runs\//, ""));
    }
    if (method === "Page.frameNavigated" && !params.frame.parentId) page = params.frame.url;
    if (method === "Page.loadEventFired" && page.endsWith("/model.html")) seen.push("load");
  });
  await browser.send("Page.navigate", { url: base + "verification/model.html" }, browser.session);
  await browser.until("document.querySelector('#step')?.disabled === false", "the first demo");
  assert.deepEqual(seen.slice(0, 2).sort(), ["model.json", "model/index.json"]);
  assert.deepEqual(seen.slice(2), ["load"]);
});
