"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, staticSite, skip } = require("../../build/harness.js");

test("Metrics page shows the revision's counts and its data offline", { skip, timeout: 300000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8" }).trim();
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  await browser.go(base + "process/metrics/index.html");
  await browser.until("document.getElementById('review-state')", "metrics filled");

  assert.match(await browser.evalOrNull("document.getElementById('metrics-source').textContent"),
    new RegExp(`^Process evidence \\d{4}-\\d\\d-\\d\\d / ${sha.slice(0, 7)}$`));
  const data = await browser.evalOrNull("fetch('metrics.json').then(r => r.json())");
  assert.equal(data.revision, sha);
  assert.equal(await browser.evalOrNull("document.querySelectorAll('#agent-log tbody tr').length"),
    Object.keys(data.agent_log.days).length);
  assert.equal(await browser.evalOrNull("document.querySelectorAll('#quoted details.evidence').length"), data.quoted.length);

  await browser.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 1, mobile: false }, browser.session);
  assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), "no horizontal scroll at 360 px");
  await browser.send("Fetch.disable", {}, browser.session);
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
