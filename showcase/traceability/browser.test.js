"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, SITE, BOOKMARKS, shown, staticSite, skip } = require("../build/harness.js");
const { PULL_REQUEST } = require("../build/lint/lint.js");

async function offlineSite(t, prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const site = await staticSite(t, root);
  site.browser.allowedOrigin = new URL(site.base).origin;
  site.browser.blocked = [];
  await site.browser.send("Fetch.enable", {}, site.browser.session);
  return site;
}

async function pressKey(browser, key, windowsVirtualKeyCode) {
  for (const type of ["keyDown", "keyUp"]) {
    await browser.send("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode }, browser.session);
  }
}

const TRACE_READY = "document.querySelectorAll('.trace-id').length > 0 && !document.getElementById('filter').disabled";
const SHOWN_IDS = "[...document.querySelectorAll('.trace-id:not([hidden]) h2')].map(h => h.textContent)";
const TRACE_IDS = JSON.parse(fs.readFileSync(path.join(SITE, "runs/ids.json"), "utf8"));
const runIdsOf = (name, file) => {
  const data = JSON.parse(fs.readFileSync(path.join(SITE, "runs", name + ".json"), "utf8"));
  return data.runs.find((r) => r.file === file).ids;
};

test("Traceability follows P1, T5 and T6 to their captured steps and back offline", { skip }, async t => {
  const { browser, base } = await offlineSite(t, "bridge-offline-trace-");
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "traceability/index.html#q=P1%20T5%20T6");
  await browser.until(TRACE_READY, "the trace page");
  assert.deepEqual(await browser.evalOrNull(SHOWN_IDS), ["P1", "T5", "T6"]);
  assert.equal(await browser.evalOrNull("document.getElementById('filter').value"), "P1 T5 T6");
  assert.equal(await browser.evalOrNull("document.querySelector('header [aria-current]')"), null, "Traceability is no report section yet");
  assert.match(await browser.evalOrNull("document.getElementById('counts').textContent"),
    /Transitions: \d+ of \d+ exercised by a scenario line/);
  for (const id of ["P1", "T5", "T6"]) {
    const card = `document.getElementById('id-${id}')`;
    const got = await browser.evalOrNull(`({
      languages: [...${card}.querySelectorAll('dt')].map(d => d.textContent),
      steps: [...${card}.querySelectorAll('.step')].map(a => [a.textContent, a.getAttribute('href')]),
      cited: ${card}.querySelectorAll('dd a').length })`);
    assert.deepEqual(got.languages, ["SPEC.md", "TLA+", "Ada", "Java", "Rust"], id);
    assert.equal(got.cited, Object.values(TRACE_IDS.ids[id]).flat().length, id);
    assert.deepEqual(got.steps, TRACE_IDS.lines[id].map(([name, file, n]) =>
      [name.split("_")[0].toUpperCase() + " line " + n, "../simulation/index.html?run=" + name + "#step=" + n]), id);
    for (const [name, file, n] of TRACE_IDS.lines[id]) assert.ok(runIdsOf(name, file)[n - 1].includes(id), id + " " + name + ":" + n);
  }
  assert.match(await browser.evalOrNull("document.querySelector('#id-T5 dd').parentElement.parentElement.textContent"), /SPARK proof/);
  assert.match(await browser.evalOrNull("document.getElementById('id-T5').textContent"), /AUnit.*JUnit.*Rust tests/s);

  await browser.evalOrNull("document.getElementById('at-T5.0').focus(), true");
  await pressKey(browser, "Enter", 13);
  await browser.until("location.pathname.endsWith('/simulation/index.html') && document.querySelector('#play:enabled')", "S5 in Simulation");
  assert.equal(await browser.evalOrNull("location.search + location.hash"), "?run=s5_car_stays#step=8");
  assert.equal(await browser.evalOrNull("document.getElementById('count').textContent"), "8 / 37");
  assert.deepEqual(await browser.evalOrNull("[...document.querySelectorAll('#ids .idchip-link')].map(a => a.textContent)"), ["T5"]);
  await browser.evalOrNull("history.back(), true");
  await browser.until("location.pathname.endsWith('/traceability/index.html') && document.activeElement?.id === 'at-T5.0'", "focus back on S5 line 8");
  assert.deepEqual(await browser.evalOrNull(SHOWN_IDS), ["P1", "T5", "T6"]);

  await browser.go(base + "simulation/index.html?run=s5_car_stays#step=10");
  await browser.until("document.querySelector('#play:enabled')", "S5 line 10");
  await browser.evalOrNull("document.querySelector('#ids .idchip-more').click(), true");
  await browser.evalOrNull("document.querySelector('.idpop .idpop-trace').click(), true");
  await browser.until(TRACE_READY + " && location.hash === '#q=T6&at=T6.0' && document.activeElement?.id === 'at-T6.0'", "T6's evidence at S5 line 10");
  assert.deepEqual(await browser.evalOrNull(SHOWN_IDS), ["T6"]);
  assert.ok(await browser.evalOrNull("[...document.querySelectorAll('#id-T6 .step')].some(a => a.getAttribute('href') === '../simulation/index.html?run=s5_car_stays#step=10')"));
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});

test("Traceability lists only matched lines and keeps ids with no captured match", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.go(base + "traceability/index.html");
  await browser.until(TRACE_READY, "the trace page");
  const links = await browser.evalOrNull("[...document.querySelectorAll('.step')].map(a => [a.closest('.trace-id').querySelector('h2').textContent, a.getAttribute('href')])");
  assert.equal(links.length, Object.values(TRACE_IDS.lines).flat().length);
  for (const [id, href] of links) {
    const url = new URL(href, "http://x/simulation/");
    const name = url.searchParams.get("run"), log = url.searchParams.get("log");
    const n = Number(/step=(\d+)/.exec(url.hash)[1]);
    assert.ok(runIdsOf(name, name + (log ? "." + log : "") + ".actual.txt")[n - 1].includes(id), id + " " + href);
  }
  const unexercised = require("../../site/source-core.js").traceIds(TRACE_IDS).filter((id) => !(TRACE_IDS.lines[id] || []).length);
  assert.equal(await browser.evalOrNull("[...document.querySelectorAll('.trace-id')].filter(c => !c.querySelector('.step')).length"), unexercised.length);
  await browser.evalOrNull("{ const f = document.getElementById('filter'); f.value = 'T35'; f.dispatchEvent(new Event('input')); } true");
  assert.deepEqual(await browser.evalOrNull(SHOWN_IDS), ["T35"]);
  assert.match(await browser.evalOrNull("document.querySelector('#id-T35 .steps').textContent"), /No captured line exercises T35; cited by /);
  assert.equal(await browser.evalOrNull("location.hash"), "#q=T35");
  await browser.evalOrNull("{ const f = document.getElementById('filter'); f.value = 'Q9'; f.dispatchEvent(new Event('input')); } true");
  assert.deepEqual(await browser.evalOrNull(SHOWN_IDS), []);
  assert.equal(await browser.evalOrNull("document.getElementById('shown').textContent"), "No id matches “Q9”");
  assert.deepEqual(browser.errors, []);
});

test("Traceability opens old trace bookmarks, inspects side by side or focused, and returns by keyboard offline", { skip }, async t => {
  const { browser, base } = await offlineSite(t, "bridge-offline-trace-insp-");
  const bookmark = BOOKMARKS.bookmarks.find((b) => b.url.startsWith("trace.html"));
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "traceability/index.html#" + bookmark.url.split("#")[1]);
  await browser.until(TRACE_READY + " && document.querySelectorAll('.src-pane').length === 3", "T5 side by side from the classic bookmark");
  assert.deepEqual(await browser.evalOrNull("[...document.querySelectorAll('.src-pane-head a.src-where')].map(w => w.textContent)"),
    require("../../site/source-core.js").sideBySide(TRACE_IDS.ids.T5, TRACE_IDS.kinds).map((p) => p.path + ":" + p.line));
  assert.ok(await browser.evalOrNull(`(() => {
    const dr = document.querySelector('.src-drawer').getBoundingClientRect();
    const card = document.getElementById('id-T5').getBoundingClientRect();
    return dr.left > 0 && card.right <= dr.left && card.width > 300 && document.documentElement.scrollWidth <= innerWidth;
  })()`), "the ids stay readable beside the inspector");
  await browser.evalOrNull("document.querySelector('.src-close').click(), true");
  await browser.until("document.querySelector('.src-drawer').hidden", "closed");
  assert.equal(await browser.evalOrNull("location.hash"), "");

  await browser.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.evalOrNull("{ const f = document.getElementById('filter'); f.value = 'T5'; f.dispatchEvent(new Event('input')); } true");
  assert.equal(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), true);
  await browser.evalOrNull("document.querySelector('#id-T5 dd a').focus(), true");
  await pressKey(browser, "Enter", 13);
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-md .src-on, .src-drawer:not([hidden]) .src-line')", "SPEC.md at T5");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "SPEC.md:350");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-rev').textContent"), "Capture 2026-12-11 · 66a6c80");
  assert.ok(await browser.evalOrNull(`(() => {
    const dr = document.querySelector('.src-drawer').getBoundingClientRect();
    return dr.left === 0 && dr.width === innerWidth && dr.height === innerHeight;
  })()`), "focused view on a phone");
  await pressKey(browser, "Escape", 27);
  await browser.until("document.querySelector('.src-drawer').hidden", "closed by Escape");
  assert.equal(await browser.evalOrNull("document.activeElement.textContent"), "SPEC.md:350");
  assert.equal(await browser.evalOrNull("location.hash"), "#q=T5");
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});

// Site polish, Q10; defects 5, 6, 7 and 8
const LANDED = (id) => `(() => {
  const target = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect();
  const heading = document.getElementById(${JSON.stringify(id)}).closest('.trace-id').querySelector('.trace-head').getBoundingClientRect();
  const search = document.querySelector('.search').getBoundingClientRect();
  const header = document.querySelector('header');
  const stuck = getComputedStyle(header).position === 'sticky';
  return { scrollY, searchClearOfHeader: !stuck || search.top >= header.getBoundingClientRect().bottom - 1,
    headingBelowSearch: heading.top >= search.bottom - 1, targetInView: target.top >= (${JSON.stringify(id)}.startsWith('id-') ? search.bottom : heading.bottom) - 1
      && (target.bottom <= innerHeight + 1 || target.height > innerHeight) };
})()`;

test("Traceability deep links land with their heading below the sticky boxes, at each lint viewport", { skip }, async t => {
  const { browser, base } = await offlineSite(t, "bridge-offline-trace-land-");
  for (const viewport of PULL_REQUEST) {
    await browser.send("Emulation.setDeviceMetricsOverride", viewport, browser.session);
    for (const id of ["id-P4", "at-P4.3"]) {
      await browser.go(base + "traceability/index.html#" + id);
      await browser.until(TRACE_READY + " && document.getElementById('id-P4').closest('details').open && scrollY > 0", id + " landed");
      const at = viewport.width + "×" + viewport.height + " #" + id;
      assert.deepEqual(await browser.evalOrNull(LANDED(id)), { scrollY: await browser.evalOrNull("scrollY"),
        searchClearOfHeader: true, headingBelowSearch: true, targetInView: true }, at);
    }
  }
  assert.deepEqual(browser.errors, []);
});

test("Traceability collapses each kind to a summary row with its counts, a few screens tall, and expands it on click", { skip }, async t => {
  const { browser, base } = await offlineSite(t, "bridge-offline-trace-groups-");
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "traceability/index.html");
  await browser.until(TRACE_READY, "the trace page");
  const lines = (kind) => Object.entries(TRACE_IDS.lines).filter(([id]) => id.replace(/\d+$/, "") === kind).flatMap(([, l]) => l).length;
  const summaries = await browser.evalOrNull("[...document.querySelectorAll('.trace-group:not([open]) summary')].map(s => s.textContent)");
  assert.equal(summaries[0], "Journeys2 ids · " + lines("J") + " captured lines");
  assert.ok(summaries.includes("Properties12 ids · " + lines("P") + " captured lines"), summaries.join(" | "));
  assert.ok(await browser.evalOrNull("document.documentElement.scrollHeight <= 3 * innerHeight"), "the collapsed page fits in three screens");
  assert.equal(await browser.evalOrNull("document.getElementById('id-P4').checkVisibility()"), false);
  await browser.evalOrNull("[...document.querySelectorAll('.trace-group summary')].find(s => s.textContent.startsWith('Properties')).click(), true");
  assert.ok(await browser.evalOrNull("document.getElementById('id-P4').getBoundingClientRect().height > 0"), "P4 is shown");
  assert.deepEqual(browser.errors, []);
});

test("Traceability keeps a deep-linked group open on the way back from Simulation", { skip }, async t => {
  const { browser, base } = await offlineSite(t, "bridge-offline-trace-return-");
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "traceability/index.html#id-T5");
  await browser.until(TRACE_READY + " && document.getElementById('id-T5').closest('details').open", "T5's group open");
  await browser.evalOrNull("document.getElementById('at-T5.0').focus(), true");
  await pressKey(browser, "Enter", 13);
  await browser.until("location.pathname.endsWith('/simulation/index.html') && document.querySelector('#play:enabled')", "S5 in Simulation");
  await browser.evalOrNull("history.back(), true");
  await browser.until("location.pathname.endsWith('/traceability/index.html') && document.activeElement?.id === 'at-T5.0'", "focus back on S5 line 8");
  assert.equal(await browser.evalOrNull("document.getElementById('id-T5').closest('details').open"), true);
  assert.deepEqual(browser.errors, []);
});
