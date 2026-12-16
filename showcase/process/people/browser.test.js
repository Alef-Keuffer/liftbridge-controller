"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, staticSite, skip, sendKey } = require("../../build/harness.js");

const claims = JSON.parse(fs.readFileSync(path.join(__dirname, "claims.json"), "utf8"));

// Verifies: ADR-0016
test("People page walks the common path and cites every claim offline", { skip, timeout: 300000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "process/people/index.html");
  await browser.until("document.querySelector('[role=tab][aria-selected=true]')", "common path ready");

  assert.equal(await browser.evalOrNull("document.querySelectorAll('details.evidence').length"),
    claims.reduce((sum, claim) => sum + claim.evidence.length, 0));
  const SHOWN = "[...document.querySelectorAll('[role=tabpanel]')].filter(p => !p.hidden).map(p => p.id)";
  assert.deepEqual(await browser.evalOrNull(SHOWN), ["stage-specification"]);
  await browser.evalOrNull("document.getElementById('tab-implementations').click()");
  assert.deepEqual(await browser.evalOrNull(SHOWN), ["stage-implementations"]);
  assert.match(await browser.evalOrNull("document.getElementById('stage-implementations').innerText"), /language of their own/);
  await browser.evalOrNull("document.getElementById('tab-implementations').focus()");
  await sendKey(browser, "ArrowRight", 39);
  assert.deepEqual(await browser.evalOrNull(SHOWN), ["stage-verification"]);
  assert.equal(await browser.evalOrNull("document.activeElement.id"), "tab-verification");
  await sendKey(browser, "Home", 36);
  assert.deepEqual(await browser.evalOrNull(SHOWN), ["stage-specification"]);

  const owners = await browser.evalOrNull(`[...document.querySelectorAll('.owner')].map(o => ({
    name: o.querySelector('h3').textContent, top: o.getBoundingClientRect().top,
    sections: [...o.querySelectorAll('h4')].map(h => h.textContent) }))`);
  assert.deepEqual(owners.map(o => o.name), ["Alef Keuffer", "Diogo Ferreira", "Luís Arruda"]);
  assert.ok(owners.every(o => o.top === owners[0].top), "owners side by side at 1366 px");
  assert.ok(owners.every(o => o.sections.join() === owners[0].sections.join()));

  await browser.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 1, mobile: false }, browser.session);
  assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), "no horizontal scroll at 360 px");
  await browser.send("Fetch.disable", {}, browser.session);
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
