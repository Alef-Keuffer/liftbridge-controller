"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, staticSite, skip, chooseTheme } = require("../build/harness.js");

const FRAME = "document.querySelector('#stage iframe:not([hidden])')";
const INSIDE = FRAME + "?.contentDocument";
const READY = {
  simulation: `${INSIDE}?.querySelector('#play:enabled') && ${INSIDE}.getElementById('event').textContent`,
  compare: `${INSIDE} && !${INSIDE}.getElementById('table')?.hidden && ${INSIDE}.querySelector('h1').textContent`,
  model: `${INSIDE}?.querySelector('#back:enabled') && ${FRAME}.contentWindow.location.hash`,
  page: `${INSIDE}?.readyState === 'complete' && ${INSIDE}.querySelector('h1')?.textContent`,
};
const STOPS = [
  ["s1", READY.simulation, "In(River, ApproachOccupied)", "?run=s1_main#step=3"],
  ["s5", READY.simulation, "In(Road, BarriersDown)", "?run=s5_car_stays#step=8"],
  ["s3", READY.simulation, "In(River, Timeout)", "?run=s3_give_up_race&log=run8#step=17"],
  ["s14", READY.simulation, "Out(Span, Motor(Raise))", "?run=s14_span_stuck_raising#step=10"],
  ["s20", READY.simulation, "In(Road, BarriersDown)", "?run=s20_combined_stress#step=47"],
  ["compare", READY.compare, /^S3/, "?run=s3_give_up_race&log=run8"],
  ["counterexample", READY.model, "#step=4", "?demo=BrokenBarriers#step=4"],
  ["people", READY.page, /./, "/process/corrections/index.html"],
];
const at = (id) => `document.querySelector('#stops [data-stop=${id}]').click(), true`;
const frameAddress = FRAME + ".contentWindow.location.pathname + " + FRAME + ".contentWindow.location.search + " + FRAME + ".contentWindow.location.hash";

// Verifies: S1, S3, S5, S14, S20, P1
test("Demonstration rehearses every stop offline at 1366×768 and resumes where it left", { skip, timeout: 180000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-demo-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  const get = (expr) => browser.evalOrNull(expr);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);

  await browser.go(base + "demonstration/");
  await browser.until(READY.simulation, "the first stop");
  assert.equal(await get("document.querySelectorAll('#stops button').length"), STOPS.length);
  assert.equal(await get("document.getElementById('notes').hidden"), true, "notes hidden by default");

  for (const theme of ["light", "dark"]) {
    await chooseTheme(browser, theme);
    for (const [id, ready, shows, address] of STOPS) {
      await get(at(id));
      const where = id + " " + theme;
      const seen = await browser.until(`location.hash === '#stop=${id}' && (${ready})`, where);
      if (shows instanceof RegExp) assert.match(seen, shows, where);
      else assert.equal(seen, shows, where);
      assert.ok((await get(frameAddress)).endsWith(address), where + " starts at " + address);
      if (READY.simulation === ready) assert.equal(await get(INSIDE + ".getElementById('implPick').value"), "ada", where);
      assert.equal(await get(INSIDE + ".documentElement.dataset.theme"), theme, where + " theme");
      assert.ok(await get(`document.documentElement.scrollWidth <= innerWidth && (() => {
        const r = ${FRAME}.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight && r.height >= 450;
      })()`), where + " fits 1366×768");
      await get("document.getElementById('toggleNotes').click(), true");
      assert.ok(await get(`(() => { const n = document.getElementById('notes');
        return !n.hidden && ['point', 'noteIds', 'evidence', 'question'].every(p => document.getElementById(p).textContent.length > 0)
          && n.getBoundingClientRect().right <= innerWidth; })()`), where + " notes");
      await get("document.getElementById('toggleNotes').click(), true");
      assert.deepEqual(browser.errors, [], where);
    }
  }

  await get(at("s14"));
  await browser.until(READY.simulation, "S14");
  await get(INSIDE + ".getElementById('step').click(), " + INSIDE + ".getElementById('step').click(), true");
  await get(INSIDE + ".getElementById('step').click(), true");
  assert.equal(await get(INSIDE + ".getElementById('event').textContent"), "Out(Span, Alarm)");
  assert.equal(await get(INSIDE + ".getElementById('indications').textContent.endsWith('Alarm')"), true);

  await get(at("s5"));
  await browser.until(`${READY.simulation} === 'In(Road, BarriersDown)'`, "S5 again");
  await get(INSIDE + ".getElementById('inspect').click(), true");
  await browser.until(INSIDE + ".querySelector('.src-drawer:not([hidden]) .src-text')", "S5 inspected");
  await get(INSIDE + ".querySelector('.src-drawer .src-close').click(), true");
  await browser.until(INSIDE + ".querySelector('.src-drawer[hidden]') || !" + INSIDE + ".querySelector('.src-drawer:not([hidden])')", "inspector closed");
  assert.equal(await get(INSIDE + ".getElementById('count').textContent.split(' ')[0]"), "8");

  await get("document.getElementById('next').click(), true");
  await browser.until("location.hash === '#stop=s3' && (" + READY.simulation + ")", "next is S3");
  await get(`(() => { const p = ${INSIDE}.getElementById('runPick');
    p.value = 's3_give_up_race.run1.actual.txt'; p.dispatchEvent(new Event('change')); return true; })()`);
  await browser.until(`${FRAME}.contentWindow.location.search.includes('log=run1') && (${READY.simulation})`, "S3 run 1");
  const s3 = await get(frameAddress);

  await get(at("s14"));
  await browser.until(`${READY.simulation} === 'Out(Span, Alarm)'`, "S14 resumes at the alarm");
  await get("location.reload(), true");
  await browser.until(`location.hash === '#stop=s14' && (${READY.simulation}) === 'Out(Span, Alarm)'`, "S14 after reload");
  await get(at("s3"));
  await browser.until(`(${READY.simulation}) && ${frameAddress} === ${JSON.stringify(s3)}`, "S3 run 1 after reload");

  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
