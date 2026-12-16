"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, staticSite, skip } = require("../../build/harness.js");

async function offlineSite(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-s3-race-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const site = await staticSite(t, root);
  site.browser.allowedOrigin = new URL(site.base).origin;
  site.browser.blocked = [];
  await site.browser.send("Fetch.enable", {}, site.browser.session);
  return site;
}

// Verifies: S3, T19
test("S3 race page tallies the alternatives and opens Ada run 8's T19 in Simulation offline", { skip }, async t => {
  const { browser, base } = await offlineSite(t);
  const get = (expr) => browser.evalOrNull(expr);
  await browser.go(base + "simulation/s3-race/index.html");
  await browser.until("document.querySelectorAll('.example').length === 2 && document.querySelector('a[data-cite]') && !document.querySelector('a[data-cite]:not([href])')", "the S3 race page");
  assert.equal(await get("document.querySelector('header [aria-current]').textContent"), "Simulation");
  assert.deepEqual(await get("[...document.querySelectorAll('.order')].map(o => [o.id, o.classList.contains('unobserved')])"),
    [["alternative-1", true], ["alternative-2", false], ["alternative-3", false], ["alternative-4", true]]);
  assert.deepEqual(await get("[...document.querySelectorAll('#tally tr')].map(r => [...r.children].map(c => c.textContent))"), [
    ["Language", "Alternative 1", "Alternative 2", "Alternative 3", "Alternative 4", "Runs"],
    ["Ada/SPARK", "0", "9", "1", "0", "10"], ["Java", "0", "10", "0", "0", "10"], ["Rust", "0", "10", "0", "0", "10"],
    ["All", "0", "29", "1", "0", "30"]]);
  assert.equal(await get("document.getElementById('observed').textContent"),
    "29 of 30 runs matched alternative 2. Only Ada/SPARK run 8 (alternative 3) took T19. Alternatives 1 and 4 were not observed.");
  assert.equal(await get("document.getElementById('t19').textContent"), "1 of 30");
  assert.deepEqual(await get("[...document.querySelectorAll('.example h3')].map(h => h.textContent)"), ["Ada/SPARK run 1", "Ada/SPARK run 8"]);
  assert.deepEqual(await get("[...document.querySelectorAll('a[data-cite]')].map(a => a.href.replace(/^.*\\/blob\\//, ''))"),
    ["66a6c80c9ef1fcd2043d3103434eb1a8ab281a86/TEST.md?plain=1#L9", "66a6c80c9ef1fcd2043d3103434eb1a8ab281a86/TEST.md?plain=1#L120"]);
  const t19 = "[...document.querySelectorAll('.example:last-child .events a')].find(a => a.textContent.endsWith('T19'))";
  assert.equal(await get(t19 + ".getAttribute('href')"), "../index.html?run=s3_give_up_race&log=run8#step=20");
  await get(t19 + ".click(), true");
  await browser.until("document.getElementById('count') && /^20 \\//.test(document.getElementById('count').textContent)", "Simulation at run 8, step 20");
  assert.equal(await get("document.getElementById('runPick').selectedOptions[0].textContent"), "run8");
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
