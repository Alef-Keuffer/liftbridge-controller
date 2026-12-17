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

async function offlineDemonstration(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-demo-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  return { browser, base, get: (expr) => browser.evalOrNull(expr) };
}

const viewport = (browser, width, height) =>
  browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);

// Verifies: D8
test("Demonstration rehearses every stop offline at 1366×768 and resumes where it left", { skip, timeout: 180000 }, async t => {
  const { browser, base, get } = await offlineDemonstration(t);
  await viewport(browser, 1366, 768);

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

const HEADERS_SHOWN = `[document, ${INSIDE}].flatMap(d => [...d.querySelectorAll('header')]).filter(h => h.checkVisibility()).length`;
const BRIDGE_IN_VIEW = `(() => {
  const frame = ${FRAME}, scene = frame.contentDocument.querySelector('#scene svg');
  if (!scene) return 'no bridge';
  const box = frame.getBoundingClientRect(), r = scene.getBoundingClientRect();
  const top = box.top + frame.clientTop + r.top, bottom = box.top + frame.clientTop + r.bottom;
  return r.top >= -1 && r.bottom <= frame.contentWindow.innerHeight + 1 && r.height > 100
    && top >= -1 && bottom <= innerHeight + 1 && box.left + r.left >= 0 && box.left + r.right <= innerWidth;
})()`;

// Verifies: D8
test("Demonstration shows one site header and the whole bridge at 1366×768 and 390×844", { skip, timeout: 240000 }, async t => {
  const { browser, base, get } = await offlineDemonstration(t);
  for (const [width, height] of [[1366, 768], [390, 844]]) {
    await viewport(browser, width, height);
    await browser.go(base + "demonstration/");
    await browser.until(READY.simulation, "the first stop at " + width);
    for (const theme of ["light", "dark"]) {
      await chooseTheme(browser, theme);
      for (const [id, ready] of STOPS) {
        await get(at(id));
        const where = id + " " + theme + " " + width + "×" + height;
        await browser.until(`location.hash === '#stop=${id}' && (${ready})`, where);
        await browser.until(`${HEADERS_SHOWN} === 1`, where + ": one site header");
        assert.equal(await get("document.querySelector('header').checkVisibility()"), true, where + ": the outer header");
        if (await get("!!" + INSIDE + ".querySelector('#scene svg')")) {
          await browser.until(BRIDGE_IN_VIEW + " === true", where + ": the whole bridge in view");
        }
      }
    }
  }
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
