"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, open, pick, staticSite, skip, chooseTheme, sendKey } = require("../build/harness.js");

const COMPARED = "!document.getElementById('table').hidden";
const COMPARE_STATE = `({
  runs: Object.fromEntries([...document.querySelectorAll('#runs .run')].map(c => [c.dataset.impl, c.querySelector('select')?.selectedOptions[0].textContent ?? null])),
  files: [...document.querySelectorAll('#runs .file')].map(p => p.textContent),
  alternatives: document.getElementById('alternatives').hidden ? null : document.getElementById('alternatives').textContent,
  rows: document.querySelectorAll('#rows tr').length,
  differ: document.querySelectorAll('#rows tr.differs').length,
  aligned: document.querySelectorAll('#rows tr:not(.gap):not(.unaligned)').length,
  differences: document.getElementById('differences').textContent,
})`;

// Verifies: S3, D8
test("Compare lines up S3 with each language's own run, inspects source and returns from Simulation", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  const get = (expr) => browser.evalOrNull(expr);
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "compare/index.html?run=s3_give_up_race&log=run8");
  await browser.until(COMPARED, "S3 run 8 compared");
  let state = await get(COMPARE_STATE);
  assert.deepEqual(state.runs, { ada: "run8", java: "run8", rust: "run8" });
  assert.match(state.files[0], /^s3_give_up_race\.run8\.actual\.txt · passes · alternative 3 of 4$/);
  assert.match(state.files[1], /alternative 2 of 4$/);
  assert.match(state.alternatives, /Ada\/SPARK alternative 3, Java alternative 2, Rust alternative 2/);
  assert.match(await get("document.querySelector('#runs .run .verdicts').textContent"), /tracecheck ✓ 3 of 4/);
  assert.equal(state.differences, state.differ + " of " + state.aligned + " aligned rows differ between the runs.");
  assert.match(await get("document.querySelector('h1').textContent"), /^S3/);

  await get(pick("run-java", "(o) => o.textContent === 'run3'"));
  assert.equal(await get("location.search"), "?run=s3_give_up_race&ada=run8&java=run3&rust=run8");
  assert.equal(await get("document.activeElement.id"), "run-java");
  state = await get(COMPARE_STATE);
  assert.deepEqual(state.runs, { ada: "run8", java: "run3", rust: "run8" });
  assert.match(state.files[1], /^s3_give_up_race\.run3\.actual\.txt/);

  await get("(() => { const c = document.getElementById('onlyDiffers'); c.click(); return true; })()");
  assert.equal(await get("[...document.querySelectorAll('#rows tr')].filter(r => r.checkVisibility()).length"), state.differ);
  await get("document.getElementById('onlyDiffers').click(), true");

  const java = "#rows a.step[data-impl=java]";
  await get(`document.querySelector('${java}').focus(), true`);
  const first = await get("document.activeElement.dataset.step");
  await sendKey(browser, "ArrowDown", 40);
  const second = await get("document.activeElement.dataset.impl + '.' + document.activeElement.dataset.step");
  assert.equal(second, "java." + (Number(first) + 1));
  await sendKey(browser, "ArrowUp", 38);
  assert.equal(await get("document.activeElement.dataset.step"), first);

  const target = `[...document.querySelectorAll('${java}')].find(a => a.textContent.includes('Out(Road, Light(Red))'))`;
  const step = await get(target + ".dataset.step");
  assert.match(await get(target + ".href"), new RegExp("/simulation/index\\.html\\?run=s3_give_up_race&impl=java&log=run3#step=" + step + "$"));
  await get(target + ".click(), true");
  await browser.until("document.querySelector('#play:enabled')", "Simulation at the Java line");
  assert.equal(await get("document.getElementById('implPick').value"), "java");
  assert.equal(await get("document.getElementById('runPick').selectedOptions[0].textContent"), "run3");
  assert.match(await get("document.getElementById('count').textContent"), new RegExp("^" + step + " / "));
  assert.equal(await get("document.getElementById('event').textContent"), "Out(Road, Light(Red))");
  await get("history.back(), true");
  await browser.until(COMPARED + " && document.activeElement.matches('a.step')", "back on Compare");
  assert.equal(await get("location.search"), "?run=s3_give_up_race&ada=run8&java=run3&rust=run8");
  assert.equal(await get("location.hash"), "#at=java." + step);
  assert.deepEqual((await get(COMPARE_STATE)).runs, { ada: "run8", java: "run3", rust: "run8" });
  assert.equal(await get("document.activeElement.dataset.impl + '.' + document.activeElement.dataset.step"), "java." + step);
  assert.ok(await get("(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()"));

  const line = "[...document.querySelectorAll('#rows .line-open')].find(a => a.textContent === '107')";
  await get(line + ".focus(), true");
  await sendKey(browser, "Enter", 13);
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "expected line in the inspector");
  assert.equal(await get("document.querySelector('.src-where').textContent"), "scenarios/s3_give_up_race.expected.txt:107");
  assert.equal(await get("document.querySelector('.src-rev').textContent"), "Capture 2026-12-11 · 66a6c80");
  await sendKey(browser, "Escape", 27);
  await browser.until("document.querySelector('.src-drawer').hidden === true", "closed by Escape");
  assert.equal(await get("document.activeElement.textContent"), "107");
  assert.equal(await get("location.search"), "?run=s3_give_up_race&ada=run8&java=run3&rust=run8");
  assert.deepEqual(browser.errors, []);
});

// Verifies: S1, T1, D8
test("Compare shows S1's three runs on one alternative and opens an id's source", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  const get = (expr) => browser.evalOrNull(expr);
  await browser.go(base + "compare/index.html?run=s1_main");
  await browser.until(COMPARED, "S1 compared");
  const state = await get(COMPARE_STATE);
  assert.deepEqual(state.runs, { ada: null, java: null, rust: null });
  assert.equal(state.alternatives, null);
  assert.deepEqual(state.files, ["s1_main.actual.txt · passes", "s1_main.actual.txt · passes", "s1_main.actual.txt · passes"]);
  assert.match(await get("[...document.querySelectorAll('#rows tr.first')].find(r => r.querySelector('.line-open')?.textContent === '9').innerText"),
    /T1[\s\S]*In\(Road, SpanOccupied\)[\s\S]*In\(Road, SpanOccupied\)[\s\S]*In\(Road, SpanOccupied\)/);
  assert.match(await get("[...document.querySelectorAll('#rows td .bound')].map(b => b.textContent).join('\\n')"), /✓/);
  await get("[...document.querySelectorAll('#rows .idchip-link')].find(a => a.textContent === 'T1').click(), true");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-md .src-on')", "T1 in the inspector");
  assert.match(await get("document.querySelector('.src-where').textContent"), /^SPEC\.md:\d+$/);
  assert.match(await get("location.hash"), /src=SPEC\.md/);
  await browser.go(base + "compare/index.html?run=s1_main" + (await get("location.hash")));
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-md .src-on')", "bookmarked inspector");
  assert.match(await get("document.querySelector('.src-where').textContent"), /^SPEC\.md:\d+$/);
  await browser.go(base + "compare/index.html?run=live");
  await browser.until("/No run named/.test(document.getElementById('message').textContent)", "no live run");
  assert.deepEqual(browser.errors, []);
});

// Verifies: S1, S3
test("Compare reads offline on phones and desktops", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-cmp-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  for (const [width, height] of [[360, 740], [390, 844], [1366, 768], [1440, 900]]) {
    await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);
    for (const url of ["compare/index.html?run=s1_main", "compare/index.html?run=s3_give_up_race&ada=run8&java=run3"]) {
      for (const theme of ["light", "dark"]) {
        await browser.go(base + url);
        await browser.until(COMPARED, url);
        await chooseTheme(browser, theme);
        const where = [url, width, height, theme].join(" ");
        assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), where + " fits its width");
        assert.ok(await browser.evalOrNull(`[...document.querySelectorAll('#rows td.log, #runs .run')].every(e => {
          const r = e.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1;
        })`), where + " cells unclipped");
        assert.ok(await browser.evalOrNull(`[...document.querySelectorAll('#rows td.log')].every(td => {
          const style = getComputedStyle(td);
          return parseFloat(style.fontSize) >= 12;
        })`), where + " readable");
        assert.deepEqual(browser.errors, [], where);
      }
    }
  }
  assert.deepEqual(browser.blocked, []);
});
