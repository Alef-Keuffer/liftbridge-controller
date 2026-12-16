"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, staticSite, skip } = require("../build/harness.js");

test("Process timeline renders weeks of cited claims offline", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-process-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  await browser.send("Emulation.setDeviceMetricsOverride",
    { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "process/index.html");
  await browser.until("document.querySelector('header [aria-current]')?.textContent === 'Process'", "Process marked current");
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8" }).trim();
  assert.match(await browser.evalOrNull("document.querySelector('#timeline .source').innerText"),
    new RegExp("^Process evidence \\d{4}-\\d\\d-\\d\\d / " + head.slice(0, 7) + "$"));
  const week = "document.getElementById('week-2026-11-30').parentElement";
  assert.deepEqual(await browser.evalOrNull("[..." + week + ".querySelectorAll('.lane h4')].map(h => h.textContent)"),
    ["Shared", "Ada/SPARK", "Rust"]);
  const rust = week + ".querySelector('[data-lane=Rust] li')";
  assert.match(await browser.evalOrNull(rust + ".innerText"), /^2 December\n+The Rust skeleton started/);
  const lanes = await browser.evalOrNull("[..." + week + ".querySelectorAll('.lane')].map(l => Math.round(l.getBoundingClientRect().top))");
  assert.equal(new Set(lanes).size, 1, "lanes of one week side by side on a wide screen: " + lanes);
  const evidence = rust + ".querySelector('details.evidence')";
  assert.equal(await browser.evalOrNull(evidence + ".querySelector('blockquote').checkVisibility()"), false);
  await browser.evalOrNull(evidence + ".querySelector('summary').click(), true");
  assert.match(await browser.evalOrNull(evidence + ".querySelector('blockquote').innerText"),
    /^agent-log\/2026-12-02-0912Z-rust-skeleton\.md:5\n/);
  assert.match(await browser.evalOrNull(evidence + ".querySelector('a').href"),
    new RegExp("/blob/" + head + "/agent-log/2026-12-02-0912Z-rust-skeleton\\.md\\?plain=1#L5$"));
  assert.ok(await browser.evalOrNull("document.querySelectorAll('#timeline details.evidence').length") >= 20);
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
