"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, SITE, WAIT_MS, Browser, open, pick, staticSite, skip, chooseTheme } = require("../build/harness.js");

// Verifies: S5, D8, T5, T6
test("Simulation holds Step steady while the S5 log and diagram follow", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.go(base + "simulation/index.html");
  await browser.until("document.querySelector('#step')?.disabled === false", "S5 ready");
  for (const [width, height] of [[360,740], [390,844], [1366,650], [1366,768], [1440,900]]) {
    await browser.send("Emulation.setDeviceMetricsOverride",
      { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);
    for (const theme of ["light", "dark"]) {
      await chooseTheme(browser, theme);
      assert.equal(await browser.evalOrNull("getComputedStyle(document.documentElement).colorScheme"), theme);
      const positions = await browser.evalOrNull(`(() => {
        const get = id => document.getElementById(id);
        get('reset').click();
        const rect = el => el.getBoundingClientRect();
        const start = rect(get('step'));
        const log = rect(get('log'));
        return Array.from({length: 37}, () => {
          get('step').click();
          const active = get('log').querySelector('[aria-current]');
          const row = rect(active);
          const step = rect(get('step'));
          return { steady: start.x === step.x && start.y === step.y && step.bottom <= innerHeight &&
            row.top >= log.top && row.bottom <= log.bottom && !scrollY &&
            ['event', 'scene', 'inspect'].every(id => rect(get(id)).bottom <= innerHeight) &&
            (innerWidth <= 1120 || rect(get('diagram')).bottom <= innerHeight),
            matches: active.textContent.includes(get('event').textContent),
            diagram: get('diagram').querySelector('.transition')?.innerText.replace(/\\s+/g, ' '),
            indications: get('indications').textContent };
        });
      })()`);
      positions.forEach(({ steady, matches }, i) => assert.ok(steady && matches, [width, height, theme, i+1].join(" ")));
      assert.match(positions[7].diagram, /Road T5 Closing → released → WaitingClear/);
      assert.match(positions[9].diagram, /Road T6 WaitingClear → Closed/);
      assert.match(positions[7].indications, /Barrier down · Span down · Boat signal red · Car on span/);
      assert.match(positions[11].indications, /Span rising/);
      assert.match(positions[13].indications, /Span raised · Boat signal red/);
      assert.match(positions[16].indications, /Boat signal green/);
      assert.match(positions[25].indications, /Span lowering/);
      assert.match(positions[32].indications, /Road red · Barrier up · Span down/);
      assert.match(positions[34].indications, /Road green/);
    }
  }
  assert.deepEqual(browser.errors, []);
});

// Verifies: S5, D8, T5
test("Simulation pauses for source inspection on a narrow screen with reduced motion", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  }, browser.session);
  await browser.send("Emulation.setDeviceMetricsOverride",
    { width: 360, height: 740, deviceScaleFactor: 1, mobile: false }, browser.session);
  const key = async (key, windowsVirtualKeyCode) => {
    for (const type of ["keyDown", "keyUp"]) {
      await browser.send("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode,
        text: type === "keyDown" && key === "Enter" ? "\r" : "" }, browser.session);
    }
  };
  await browser.go(base + "simulation/index.html");
  await browser.until("document.querySelector('#step')?.disabled === false", "S5 ready");
  assert.equal(await browser.evalOrNull("document.querySelector('#event').textContent"), "At rest");
  await browser.evalOrNull("document.querySelector('#log button:nth-child(7)').click(); document.querySelector('#step').focus()");
  await key("Enter", 13);
  const event = "document.querySelector('#event').textContent";
  assert.equal(await browser.evalOrNull(event), "In(Road, BarriersDown)");
  await browser.evalOrNull(`(() => {
    const inspect = document.getElementById('inspect');
    inspect.focus();
    inspect.addEventListener('keydown', () => {
      const play = document.getElementById('play');
      play.click();
      window.playBeforeInspect = play.textContent;
    }, { once: true });
  })()`);
  assert.equal(await browser.evalOrNull("document.activeElement.id"), "inspect");
  await key("Enter", 13);
  assert.equal(await browser.evalOrNull("window.playBeforeInspect"), "Pause");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "source inspector open");
  assert.equal(await browser.evalOrNull("document.querySelector('#play').textContent"), "Play");
  assert.equal(await browser.evalOrNull("document.getAnimations().length"), 0);
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "scenarios/s5_car_stays.expected.txt:17");
  assert.ok(await browser.evalOrNull("document.querySelector('.src-drawer .src-text').textContent.includes(" + event + ")"));
  assert.ok(await browser.evalOrNull("(() => { const r = document.querySelector('.src-drawer').getBoundingClientRect(); return r.left === 0 && r.width === innerWidth && r.height === innerHeight; })()"), "focused small-screen view");
  assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"));
  const inspected = await browser.evalOrNull(event);
  await key("Escape", 27);
  await browser.until("document.querySelector('.src-drawer')?.hidden === true", "return to replay");
  assert.equal(await browser.evalOrNull("document.activeElement.id"), "inspect");
  assert.equal(await browser.evalOrNull(event), inspected);
  await browser.advancePastNextFrame();
  assert.equal(await browser.evalOrNull("document.getElementById('play').textContent"), "Play", "deliberate resume");
  assert.equal(await browser.evalOrNull(event), inspected, "step stays paused after closing");
  await browser.evalOrNull("document.querySelector('#log button:nth-child(8)').click()");
  for (const [width, height] of [[360,740], [740,360]]) {
    await browser.send("Emulation.setDeviceMetricsOverride",
      { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);
    await browser.evalOrNull("scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }), true");
    await browser.until("scrollY + innerHeight >= document.documentElement.scrollHeight", "bottom of the replay");
    assert.ok(await browser.evalOrNull(`["event", "step", "inspect", "log"].every(id => {
      const box = document.getElementById(id).getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight;
    }) && document.querySelector('#inspect').getBoundingClientRect().bottom <=
      document.querySelector('#log').getBoundingClientRect().top`), "controls and log at " + width);
  }
  assert.match(await browser.evalOrNull("document.querySelector('.current').innerText"), /T5/);
  assert.match(await browser.evalOrNull("document.querySelector('#log [aria-current]').innerText"), /T5/);
  assert.deepEqual(browser.errors, []);
});

async function playUntil(browser, selector, text, action) {
  const result = await browser.evalOrNull(`new Promise((resolve, reject) => {
    const target = document.querySelector('${selector}');
    const play = document.getElementById('play');
    const observer = new MutationObserver(() => {
      if (!target.textContent.includes(${JSON.stringify(text)})) return;
      observer.disconnect();
      clearTimeout(deadline);
      try {
        resolve(${action});
      } catch (error) {
        reject(error);
      }
    });
    const deadline = setTimeout(() => {
      observer.disconnect();
      resolve(null);
    }, ${WAIT_MS});
    observer.observe(target, { childList: true, subtree: true, characterData: true });
    play.click();
  })`);
  assert.notEqual(result, null, "waiting for " + text);
  return result;
}

// Verifies: S5, D8, T14
test("Simulation respects motion preference during a recorded raise", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.go(base + "simulation/index.html");
  await browser.until("document.querySelector('#step')?.disabled === false", "S5 ready");
  for (const value of ["reduce", "no-preference"]) {
    await browser.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value }],
    }, browser.session);
    await browser.evalOrNull("document.querySelector('#log button:nth-child(11)').click()");
    await browser.evalOrNull("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))");
    const moving = await playUntil(browser, "#indications", "Span rising",
      "document.querySelector('#span').getAnimations().length > 0");
    assert.equal(moving, value === "no-preference");
    await browser.evalOrNull("document.querySelector('#reset').click()");
  }
});

const indicationsOf = (s) => ["Road " + s.roadLight, "Barrier " + s.barriers.replace("-", " "),
  "Span " + s.span, "Boat signal " + s.boatSignal]
  .concat(s.car === "occupied" ? ["Car on span"] : [], s.approach === "occupied" ? ["Boat at approach"] : [],
    s.channel === "occupied" ? ["Boat in channel"] : [], s.alarm ? ["Alarm"] : []).join(" · ");
const runsOf = (dir) => JSON.parse(fs.readFileSync(path.join(SITE, "runs", dir, "index.json"), "utf8")).scenarios
  .map(({ name }) => JSON.parse(fs.readFileSync(path.join(SITE, "runs", dir, name + ".json"), "utf8")));
const SIMULATED = `(() => {
  const get = id => document.getElementById(id);
  const rect = el => el.getBoundingClientRect();
  get('reset').click();
  const start = rect(get('step'));
  const seen = [get('indications').textContent];
  const unsteady = [];
  while (!get('step').disabled) {
    get('step').click();
    seen.push(get('indications').textContent);
    const step = rect(get('step')), row = rect(get('log').querySelector('[aria-current]')), log = rect(get('log'));
    if (step.x !== start.x || step.y !== start.y || row.top < log.top || row.bottom > log.bottom || scrollY) unsteady.push(seen.length - 1);
  }
  return { seen, unsteady, heading: document.querySelector('h1').textContent, event: get('event').textContent, count: get('count').textContent,
    verdicts: [...document.querySelectorAll('#verdicts .verdict')].map(v => v.className.split(' ').pop() + ': ' + v.textContent) };
})()`;

// Verifies: J1, J2, E3, D8, S3
test("Simulation replays every captured run offline from commands and sensor reports", { skip, timeout: 600000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  const Bridge = require("../../site/bridge.js");
  const SourceCore = require("../../site/source-core.js");
  const summary = JSON.parse(fs.readFileSync(path.join(SITE, "runs/summary.json"), "utf8"));
  const SIZES = [[1366, 768], [360, 740], [1440, 900]];
  let played = 0;
  for (const [width, height] of SIZES) {
    await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);
    for (const impl of summary.implementations) {
      for (const data of runsOf(impl.dir)) {
        for (const run of data.runs) {
          const log = SourceCore.runLabel(data.name, run.file);
          const url = "simulation/index.html?run=" + data.name + "&impl=" + impl.name + (log ? "&log=" + log : "");
          await browser.go(base + url);
          await browser.until("document.querySelector('#play:enabled')", url);
          const got = await browser.evalOrNull(SIMULATED);
          const states = Bridge.snapshots(run.lines);
          const where = url + " at " + width + "×" + height;
          assert.deepEqual(got.seen, states.map(indicationsOf), where);
          assert.deepEqual(got.unsteady, [], where);
          assert.equal(got.count, run.lines.length + " / " + run.lines.length, url);
          assert.match(got.heading, new RegExp("^" + data.name.split("_")[0].toUpperCase() + "\u00a0 [A-Z]"), url);
          assert.equal(got.event, run.lines.at(-1)[1], url);
          assert.deepEqual(got.verdicts, SourceCore.runVerdict(run, data.alternatives).checks
            .map((c) => (c.pass ? "pass" : "fail") + ": " + c.short), url);
          if (data.name === "s14_span_stuck_raising") {
            assert.match(got.seen.at(-1), /Span rising .*Alarm$/, url);
            assert.ok(!got.seen.some((s) => s.includes("Span raised")), url);
          }
          assert.deepEqual(browser.errors, [], url);
          played++;
        }
      }
    }
  }
  assert.equal(played, SIZES.length * summary.implementations.reduce((n, i) => n + i.runs, 0));
  assert.deepEqual(browser.blocked, []);
});

// Verifies: S3, S5, D8
test("Simulation keeps bookmarked choices as the reader picks, steps, seeks and plays", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  const get = (expr) => browser.evalOrNull(expr);
  const ready = (what) => browser.until("document.querySelector('#play:enabled')", what);
  const key = async (key, windowsVirtualKeyCode) => {
    for (const type of ["keyDown", "keyUp"]) {
      await browser.send("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode }, browser.session);
    }
  };
  await browser.go(base + "simulation/index.html?run=s3_give_up_race&log=run8#step=5");
  await ready("S3 run 8");
  const lines = JSON.parse(fs.readFileSync(path.join(SITE, "runs/s3_give_up_race.json"), "utf8")).runs[7].lines.length;
  assert.equal(await get("document.getElementById('runPick').selectedOptions[0].textContent"), "run8");
  assert.equal(await get("document.getElementById('count').textContent"), "5 / " + lines);
  assert.match(await get("document.getElementById('verdicts').textContent"), /tracecheck ✓ 3 of 4/);
  assert.match(await get("document.getElementById('revision').href"), /\/site\/player\.html\?run=s3_give_up_race&log=run8#step=5$/);
  assert.match(await get("document.querySelector('h1').textContent"), /^S3/);
  await get("document.body.focus(), true");
  await key("ArrowRight", 39);
  assert.equal(await get("location.hash"), "#step=6");
  await get("(() => { const s = document.getElementById('scrub'); s.value = 2; s.dispatchEvent(new Event('input')); return true; })()");
  assert.equal(await get("document.getElementById('count').textContent"), "2 / " + lines);
  assert.equal(await get("location.hash"), "#step=2");
  await key("End", 35);
  assert.equal(await get("document.getElementById('count').textContent"), lines + " / " + lines);
  await key("Home", 36);
  assert.equal(await get("document.getElementById('count').textContent"), "0 / " + lines);

  await get(pick("runPick", "(o) => o.textContent === 'run3'"));
  await browser.until("/log=run3/.test(location.search)", "run 3 in the address");
  await ready("S3 run 3");
  assert.match(await get("document.getElementById('verdicts').textContent"), /tracecheck ✓ 2 of 4/);
  await get(pick("implPick", "(o) => o.value === 'java'"));
  await browser.until("/impl=java/.test(location.search) && /run=s3_give_up_race/.test(location.search)", "Java's S3");
  await ready("Java S3");
  assert.match(await get("document.getElementById('revision').textContent"), /^Java/);
  await get(pick("scenarioPick", "(o) => o.value === 's14_span_stuck_raising'"));
  await browser.until("/run=s14_span_stuck_raising&impl=java/.test(location.search)", "Java's S14");
  await ready("Java S14");

  await browser.go(base + "simulation/index.html?run=s5_car_stays#step=8");
  await ready("S5 at BarriersDown");
  assert.equal(await get("document.getElementById('event').textContent"), "In(Road, BarriersDown)");
  assert.deepEqual(await get("[...document.querySelectorAll('#ids .idchip-link')].map(a => a.textContent)"), ["T5"]);
  assert.match(await get("document.getElementById('expected').textContent"), /expected line 17/);
  assert.match(await get("document.getElementById('diagram').textContent"), /timer 5000 ms: 892 ms left/);
  await key("ArrowRight", 39);
  assert.match(await get("document.getElementById('diagram').textContent"), /timer 5000 ms: stopped/);
  await browser.go(base + "simulation/index.html?run=s5_car_stays#step=35");
  await ready("S5 at Light(Green)");
  assert.match(await get("document.getElementById('expected').textContent"), /within 25\.0 s of t2: 19\.2 s ✓/);
  await get("(() => { const s = document.getElementById('speed'); s.value = '16'; s.dispatchEvent(new Event('change')); return true; })()");
  assert.equal(await playUntil(browser, "#count", "36 / 37", "(play.click(), target.textContent)"), "36 / 37");
  assert.equal(await get("document.getElementById('play').textContent"), "Play");
  await browser.advancePastNextFrame();
  assert.equal(await get("document.getElementById('count').textContent"), "36 / 37", "Pause holds the event");
  assert.deepEqual(browser.errors, []);
});

test("Simulation names a run that was not captured", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.go(base + "simulation/index.html?run=live");
  await browser.until("/No run named/.test(document.getElementById('event').textContent)", "no live run");
  assert.equal(await browser.evalOrNull("document.getElementById('play').disabled"), true);
  assert.deepEqual(browser.errors, []);
});

// Verifies: S3, S5, T5, T19, D8
test("Simulation inspects Markdown, diagrams and code on S3 Ada run 8 and S5 offline", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-insp-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  const key = async (k, windowsVirtualKeyCode) => {
    for (const type of ["keyDown", "keyUp"]) {
      await browser.send("Input.dispatchKeyEvent", { type, key: k, windowsVirtualKeyCode }, browser.session);
    }
  };
  const ready = (what) => browser.until("document.querySelector('#play:enabled')", what);

  await browser.send("Emulation.setDeviceMetricsOverride",
    { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "simulation/index.html?run=s3_give_up_race&log=run8#step=20&src=SPEC.md:400:r;ada/src/system/river_controller.adb:68:c&tab=1");
  await ready("S3 Ada run 8 deep link");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text .hljs-keyword')", "highlighted Ada code");
  assert.equal(await browser.evalOrNull("document.getElementById('scenarioPick').value"), "s3_give_up_race");
  assert.equal(await browser.evalOrNull("document.getElementById('implPick').value"), "ada");
  assert.equal(await browser.evalOrNull("document.getElementById('runPick').selectedOptions[0].textContent"), "run8");
  assert.equal(await browser.evalOrNull("document.getElementById('count').textContent"), "20 / 35");
  assert.equal(await browser.evalOrNull("document.getElementById('event').textContent"), "In(River, ChannelOccupied)");
  assert.equal(await browser.evalOrNull("document.getElementById('play').textContent"), "Play");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "ada/src/system/river_controller.adb:68");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-rev').textContent"), "Capture 2026-12-11 · 66a6c80");
  assert.match(await browser.evalOrNull("document.querySelector('.src-github').href"),
    /\/blob\/66a6c80c9ef1fcd2043d3103434eb1a8ab281a86\/ada\/src\/system\/river_controller\.adb#L68$/);
  assert.match(await browser.evalOrNull("getComputedStyle(document.querySelector('.src-github'), '::after').content"), /internet/i);
  assert.doesNotMatch(await browser.evalOrNull("getComputedStyle(document.querySelector('#expected a'), '::after').content"), /internet/i);
  assert.ok(await browser.evalOrNull(`(() => {
    const ev = document.getElementById('event').getBoundingClientRect();
    const dr = document.querySelector('.src-drawer').getBoundingClientRect();
    const line = document.querySelector('.src-line').getBoundingClientRect();
    const body = document.querySelector('.src-body').getBoundingClientRect();
    return dr.left > 0 && ev.right <= dr.left && ev.width > 150 &&
      line.top >= body.top && line.bottom <= body.bottom &&
      document.documentElement.scrollWidth <= innerWidth;
  })()`), "side-by-side layout and readable current line");
  await browser.evalOrNull("document.querySelectorAll('.src-pick')[0].click(), true");
  await browser.until("document.querySelector('.src-md .src-on') && document.querySelector('.src-md pre.mermaid svg')?.getBoundingClientRect().width > 0",
    "SPEC.md rendered with Mermaid diagram");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "SPEC.md:400");
  await browser.evalOrNull("[...document.querySelectorAll('.src-view')].find(b => b.textContent === 'Code').click(), true");
  await browser.until("document.querySelector('.src-code .src-line')", "SPEC.md code view");
  await browser.evalOrNull("document.querySelector('#expected a').click(), true");
  await browser.until("document.querySelector('.src-where').textContent === 'scenarios/s3_give_up_race.expected.txt:107'", "expected log tab");
  assert.equal(await browser.evalOrNull("document.querySelectorAll('.src-tab').length"), 3);
  await browser.evalOrNull("document.querySelector('.src-close').click(), true");
  await browser.until("document.querySelector('.src-drawer').hidden === true", "closed via Close button");
  assert.equal(await browser.evalOrNull("location.hash"), "#step=20");
  assert.equal(await browser.evalOrNull("document.getElementById('runPick').selectedOptions[0].textContent"), "run8");
  assert.equal(await browser.evalOrNull("document.getElementById('count').textContent"), "20 / 35");

  await browser.go(base + "simulation/index.html?run=s5_car_stays#step=8");
  await ready("S5 at step 8");
  assert.equal(await browser.evalOrNull(`(() => {
    document.getElementById('play').click();
    const playing = document.getElementById('play').textContent;
    const chip = document.querySelector('#ids .idchip-link');
    chip.focus();
    chip.click();
    return playing;
  })()`), "Pause");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-md .src-on')", "T5 in SPEC.md");
  assert.equal(await browser.evalOrNull("document.getElementById('play').textContent"), "Play", "opening source pauses playback");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "SPEC.md:350");
  await browser.evalOrNull("document.querySelector('#ids .idchip-more').click(), true");
  await browser.evalOrNull("[...document.querySelectorAll('.idpop a')].find(a => a.textContent === 'ada/src/system/road_controller.adb:92').click(), true");
  await browser.until("document.querySelector('.src-where').textContent === 'ada/src/system/road_controller.adb:92'", "Ada T5 tab");
  assert.equal(await browser.evalOrNull("document.querySelectorAll('.src-tab').length"), 2);
  await browser.evalOrNull("document.querySelector('#ids .idchip-more').click(), true");
  await browser.evalOrNull("document.querySelector('.idpop .idpop-side').click(), true");
  await browser.until("document.querySelectorAll('.src-pane').length === 3", "3-language side-by-side tab");
  await browser.evalOrNull("history.back(), true");
  await browser.until("document.querySelector('.src-drawer').hidden === true", "closed by Browser Back");
  assert.equal(await browser.evalOrNull("location.hash"), "#step=8");
  assert.equal(await browser.evalOrNull("document.getElementById('scenarioPick').value"), "s5_car_stays");
  assert.equal(await browser.evalOrNull("document.getElementById('count').textContent"), "8 / 37");
  assert.equal(await browser.evalOrNull("document.activeElement.classList.contains('idchip-link') && document.activeElement.textContent"), "T5");
  await browser.advancePastNextFrame();
  assert.equal(await browser.evalOrNull("document.getElementById('play').textContent"), "Play", "stays paused after Back");
  assert.equal(await browser.evalOrNull("document.getElementById('count').textContent"), "8 / 37");

  await browser.send("Emulation.setDeviceMetricsOverride",
    { width: 360, height: 740, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.evalOrNull("document.getElementById('inspect').focus(); document.getElementById('inspect').click(), true");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "narrow inspect open");
  assert.ok(await browser.evalOrNull(`(() => {
    const dr = document.querySelector('.src-drawer').getBoundingClientRect();
    return dr.left === 0 && dr.width === innerWidth && dr.height === innerHeight &&
      document.documentElement.scrollWidth <= innerWidth;
  })()`), "focused view on narrow screen");
  await key("Escape", 27);
  await browser.until("document.querySelector('.src-drawer').hidden === true", "closed by Escape");
  assert.equal(await browser.evalOrNull("document.activeElement.id"), "inspect");
  assert.equal(await browser.evalOrNull("document.getElementById('count').textContent"), "8 / 37");
  await browser.evalOrNull("document.getElementById('inspect').click(), true");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-x')", "reopen to close via tab ×");
  await browser.evalOrNull("document.querySelector('.src-x').click(), true");
  await browser.until("document.querySelector('.src-drawer').hidden === true", "closed via tab ×");
  assert.equal(await browser.evalOrNull("document.activeElement.id"), "inspect");

  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
