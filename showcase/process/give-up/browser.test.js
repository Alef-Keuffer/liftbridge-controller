"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, staticSite, skip } = require("../../build/harness.js");

const CAPTURE = "66a6c80c9ef1fcd2043d3103434eb1a8ab281a86";

async function offlineSite(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-give-up-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const site = await staticSite(t, root);
  site.browser.allowedOrigin = new URL(site.base).origin;
  site.browser.blocked = [];
  await site.browser.send("Fetch.enable", {}, site.browser.session);
  return site;
}

// Verifies: S3, T19, T20
test("Give-up page keeps superseded wording apart from SPEC.md and leads from a review to its S3 event and back offline", { skip }, async t => {
  const { browser, base } = await offlineSite(t);
  const get = (expr) => browser.evalOrNull(expr);
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8" }).trim();
  await browser.go(base + "process/give-up/index.html");
  await browser.until("document.querySelectorAll('.event a').length === 2", "the give-up page's captured events");
  assert.equal(await get("document.querySelector('header [aria-current]').textContent"), "Process");
  assert.match(await get("document.getElementById('process').textContent"), new RegExp("^" + head.slice(0, 7) + " of \\d{4}-\\d\\d-\\d\\d$"));
  assert.equal(await get("document.getElementById('capture').textContent"), CAPTURE.slice(0, 7) + " of 2026-12-11");

  const sources = sel => get("[...document.querySelectorAll('" + sel + " details.evidence')].map(d => " +
    "[d.querySelector('small').textContent.split(' ')[0], d.querySelector('blockquote code').textContent.split(':')[0], " +
    "d.querySelector('a').href.replace(/^.*\\/blob\\/([0-9a-f]+)\\/.*$/, '$1')])");
  const history = await sources(".superseded");
  assert.equal(history.length, 4);
  assert.deepEqual(await get("[...document.querySelectorAll('.steps > li')].map(li => [li.id, li.className])"),
    [["lost-turn", "superseded"], ["no-boat-passing", "superseded"], ["slow-boat", "decided"]]);
  for (const [label, file, sha] of history) {
    assert.equal(label, "Process");
    assert.notEqual(file, "SPEC.md");
    assert.equal(sha, head);
  }
  assert.deepEqual((await sources(".authoritative")).map(([label, file, sha]) => [label, file, sha === CAPTURE]), [
    ...Array(5).fill(["Capture", "SPEC.md", true]), ...Array(4).fill(["Capture", "model/LiftBridge.tla", true])]);
  assert.equal(await get("document.querySelector('.old').getAttribute('href')"),
    "https://github.com/Alef-Keuffer/liftbridge-controller/blob/1432fe9/SPEC.md?plain=1#L47");
  const rules = await get("[...document.querySelectorAll('.authoritative details.evidence blockquote')].map(b => b.textContent).join('\\n')");
  assert.match(rules, /SignalRed/);
  for (const old of ["lost its turn", "loses its turn", "CHANNEL_CLEARANCE", "channel clearance time"]) {
    assert.doesNotMatch(rules, new RegExp(old), "superseded wording in the rows of SPEC.md: " + old);
  }

  assert.deepEqual(await get("[...document.querySelectorAll('.event a')].map(a => [a.getAttribute('href'), a.querySelector('.run').textContent])"), [
    ["../../simulation/index.html?run=s3_give_up_race&log=run1#step=19", "Ada/SPARK run1, step 19"],
    ["../../simulation/index.html?run=s3_give_up_race&log=run8#step=20", "Ada/SPARK run8, step 20"]]);
  assert.deepEqual(await get("[...document.querySelectorAll('.event .count')].map(c => c.textContent)"),
    ["29 of 30 captured runs ended this way.", "1 of 30 captured runs ended this way."]);

  await get("document.querySelector('#review-rust a[href=\"#outcome-3\"]').click(), true");
  assert.equal(await get("location.hash"), "#outcome-3");
  await get("document.querySelector('#outcome-3 .event a').click(), true");
  await browser.until("document.getElementById('count') && /^20 \\//.test(document.getElementById('count').textContent)", "Simulation at run 8, step 20");
  assert.equal(await get("document.getElementById('runPick').selectedOptions[0].textContent"), "run8");
  await get("history.back(), true");
  await browser.until("location.pathname.endsWith('/process/give-up/index.html') && document.querySelector('#outcome-3 .event a')", "back on the give-up page");
  assert.equal(await get("location.hash"), "#outcome-3");
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
