"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, PREFIX, open, pick, replaysToEnd, staticSite, skip, chooseTheme } = require("../build/harness.js");

async function openOverview(browser, base) {
  await browser.go(base + "overview/index.html");
  await browser.until("!!document.querySelector('#revision')", "Overview capture");
}

test("Overview distinguishes scenarios, repeated runs and revisions", { skip }, async (t) => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
  }, browser.session);
  await openOverview(browser, base);
  const results = await browser.evalOrNull("Array.from(document.querySelectorAll('.intro tr'), row => row.innerText)");
  assert.match(results[0] || "", /tracecheck.*safetycheck/);
  assert.deepEqual(results.slice(1).map(row => row.split(/\s+/)), [
    ["Ada/SPARK", "19/19", "19/19"], ["Java", "19/19", "19/19"], ["Rust", "19/19", "19/19"],
  ]);
  const facts = await browser.evalOrNull("document.querySelector('#facts')?.innerText");
  assert.match(facts, /3\s+implementations/i);
  assert.match(facts, /19\s+distinct scenarios/i);
  assert.match(facts, /84\s+captured runs/i);
  for (const language of ["Ada/SPARK", "Java", "Rust"]) assert.ok(facts.includes(language + " 28"));
  assert.match(facts, /2026-12-11.*66a6c80/);
  const links = await browser.evalOrNull("Array.from(document.querySelectorAll('main a'), a => a.href)");
  assert.ok(links.some(link => link.includes("/blob/66a6c80") && link.endsWith("/SPEC.md")));
  assert.ok(links.some(link => link.includes("/blob/f0df2e7") && link.endsWith("/RETROSPECTIVE.md")));
  assert.ok(links.includes(base + "site/player.html?run=s1_main"));
  await browser.until("document.querySelector('input[type=range]').valueAsNumber > 0", "S1 autoplay");
});

// Verifies: J1, J2, S1
test("Overview holds S1 still under reduced motion and steps through both journeys", { skip }, async (t) => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  }, browser.session);
  await openOverview(browser, base);
  assert.equal(await browser.evalOrNull("document.querySelector('#play').textContent"), "Play");
  assert.match(await browser.evalOrNull("document.querySelector('#event').textContent"), /In\(Span, Raised\)/);
  await browser.evalOrNull("document.querySelector('input[type=range]').focus()");
  for (const type of ["keyDown", "keyUp"]) {
    await browser.send("Input.dispatchKeyEvent", { type, key: "ArrowLeft", windowsVirtualKeyCode: 37 }, browser.session);
  }
  assert.match(await browser.evalOrNull("document.querySelector('#event').textContent"), /Out\(Span, StartTimer/);
  const step = async n => browser.evalOrNull(`(() => {
    const slider = document.querySelector('input[type=range]');
    slider.value = ${n};
    slider.dispatchEvent(new Event('input'));
    return document.querySelector('#indications').textContent.trim().replace(/\\s+/g,' ');
  })()`);
  assert.equal(await step(1), "Road green · Barrier up · Span down · Boat signal red · Car on span");
  assert.equal(await step(7), "Road red · Barrier moving down · Span down · Boat signal red · Boat at approach");
  assert.match(await step(12), /Barrier down · Span rising · Boat signal red/);
  assert.match(await step(17), /Span raised · Boat signal green/);
  assert.match(await step(21), /Boat signal red · Boat in channel/);
  assert.match(await step(26), /Span lowering · Boat signal red$/);
  assert.equal(await step(35), "Road green · Barrier up · Span down · Boat signal red");
  assert.deepEqual(browser.errors, []);
});

test("Overview fits phones and projectors and remembers a theme override", { skip }, async (t) => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "dark" }],
  }, browser.session);
  await openOverview(browser, base);
  const theme = "getComputedStyle(document.documentElement).colorScheme";
  assert.equal(await browser.evalOrNull(theme), "dark");
  await chooseTheme(browser, "light");
  await openOverview(browser, base);
  assert.equal(await browser.evalOrNull(theme), "light");
  for (const [width, height, deviceScaleFactor = 1] of [
    [360,740], [390,844], [1366,650], [1366,768], [1440,900],
    [1920,1080], [2560,1600], [1728,1117,2],
  ]) {
    await browser.send("Emulation.setDeviceMetricsOverride",
      { width, height, deviceScaleFactor, mobile: false }, browser.session);
    assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), "overflow at " + width);
    if (width >= 1366) {
      assert.ok(await browser.evalOrNull("document.querySelector('#event').getBoundingClientRect().bottom <= innerHeight"),
        "event below fold at " + height);
    }
  }
});

const REPORT_SECTIONS = ["Overview", "Specification", "Simulation", "Verification", "Process", "Demonstration"];

test("Overview, Simulation, Compare, Specification and Process share report destinations, tools and original documents", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  for (const page of ["overview", "simulation", "compare", "specification", "process"]) {
    await browser.go(base + page + "/index.html");
    await browser.until("!!document.querySelector('header nav')", "report navigation");
    const links = await browser.evalOrNull("Array.from(document.querySelectorAll('header nav a'), a => [a.textContent, a.href])");
    assert.deepEqual(links.map(([name]) => name), REPORT_SECTIONS);
    for (const [name, href] of links) {
      await browser.go(href);
      const target = name === "Simulation" ? "#step:enabled" : "#" + name.toLowerCase();
      await browser.until(`!!document.querySelector('${target}') && document.querySelector('header [aria-current]')?.textContent === '${name}'`, href);
    }
    await browser.go(base + page + "/index.html");
    await browser.until("!!document.querySelector('header nav')", "report navigation");
    const footer = await browser.evalOrNull("Array.from(document.querySelectorAll('footer a'), a => a.href)");
    for (const file of ["site/player.html", "compare/index.html", "traceability/", "verification/model.html", "site/runs/src/SPEC.md", "site/runs/src/TEST.md"]) {
      assert.ok(footer.includes(base + file), file);
      assert.equal((await fetch(base + file)).status, 200);
    }
    assert.ok(footer.includes("https://alef-keuffer.github.io/liftbridge-controller/classic/"));
  }
});

// Verifies: S1, S5
test("Overview and Simulation follow the system and share a keyboard-accessible theme choice", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  const scheme = "getComputedStyle(document.documentElement).colorScheme";
  const prefer = value => browser.send("Emulation.setEmulatedMedia", { features: [
    { name: "prefers-color-scheme", value }, { name: "prefers-reduced-motion", value: "reduce" },
  ] }, browser.session);
  await prefer("light");
  await openOverview(browser, base);
  assert.equal(await browser.evalOrNull(scheme), "light");
  await prefer("dark");
  await browser.until(scheme + " === 'dark'", "system theme change");
  await chooseTheme(browser, "light");
  assert.equal(await browser.evalOrNull(scheme), "light");
  for (const [page, width] of [["simulation", 1366], ["overview", 360]]) {
    await browser.send("Emulation.setDeviceMetricsOverride",
      { width, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
    await browser.go(base + page + "/index.html");
    await browser.until("!!document.querySelector('#play:enabled')", page);
    assert.equal(await browser.evalOrNull(scheme), "light");
    const controls = page === "simulation"
      ? ["Scenario", "Implementation", "Reset", "Play", "Step", "Seek"]
      : ["Scenarios passed per check ↓", "Replay S1 →", "Process ↓", "Play", "S1 event"];
    for (const label of ["Lift bridge", ...REPORT_SECTIONS, "Theme", ...controls]) {
      for (const type of ["keyDown", "keyUp"]) {
        await browser.send("Input.dispatchKeyEvent", { type, key: "Tab", windowsVirtualKeyCode: 9 }, browser.session);
      }
      assert.equal(await browser.evalOrNull(`(() => {
        const el = document.activeElement;
        const rect = el.getBoundingClientRect();
        if (getComputedStyle(el).outlineStyle === 'none' || rect.top < 0 || rect.bottom > innerHeight) return null;
        if (el.id === 'revision') return el.href.split('/').pop();
        return el.getAttribute('aria-label') || el.textContent;
      })()`), label);
    }
    await chooseTheme(browser, "system");
    assert.equal(await browser.evalOrNull(scheme), "dark");
    await chooseTheme(browser, "light");
  }
});

// Verifies: S1, S5, T5
test("Overview and Simulation keep text and diagram cues distinct in both themes", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  for (const page of ["overview", "simulation"]) {
    await browser.go(base + page + "/index.html");
    await browser.until("!!document.querySelector('#play:enabled')", page);
    if (page === "simulation") await browser.evalOrNull("document.querySelector('#log button:nth-child(8)').click()");
    for (const theme of ["light", "dark"]) {
      await chooseTheme(browser, theme);
      const ratios = await browser.evalOrNull(`(() => {
        const ctx = document.createElement('canvas').getContext('2d');
        function luminance(color) {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data.slice(0, 3);
          const linear = v => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4;
          return .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);
        }
        function contrast(a, b) {
          const x = luminance(a), y = luminance(b);
          return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
        }
        const style = selector => getComputedStyle(document.querySelector(selector));
        const paper = style('html').backgroundColor;
        const ratios = {};
        for (const selector of ['header [aria-current]', 'footer a', '#indications', '#speed']) {
          ratios[selector] = contrast(style(selector).color, paper);
        }
        for (const selector of ['#road', '#signal']) {
          ratios[selector] = contrast(style(selector).fill, style(selector).stroke);
        }
        if (document.querySelector('#diagram')) {
          const target = style('.transition .target');
          ratios.target = contrast(target.color, target.backgroundColor);
          ratios.transition = contrast(style('.transition b').color, style('.transition').backgroundColor);
          ratios.event = contrast(style('#event').color, style('.current').backgroundColor);
        } else ratios.event = contrast(style('#event').color, paper);
        return ratios;
      })()`);
      for (const [key, ratio] of Object.entries(ratios)) {
        const minimum = ["#road", "#signal"].includes(key) ? 3 : 4.5;
        assert.ok(ratio >= minimum, [page, theme, key, ratio].join(" "));
      }
    }
  }
});

test("Overview follows the system and allows changes when storage is denied", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.send("Page.enable", {}, browser.session);
  await browser.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage blocked', 'SecurityError'); }
    })`,
  }, browser.session);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "dark" }],
  }, browser.session);
  await openOverview(browser, base);
  const scheme = "getComputedStyle(document.documentElement).colorScheme";
  assert.equal(await browser.evalOrNull(scheme), "dark");
  await chooseTheme(browser, "light");
  assert.equal(await browser.evalOrNull(scheme), "light");
});

// Verifies: S1, D8
test("offline report renders captured Ada, SPEC diagrams and S1 without external requests", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, server, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  await browser.go(base + "overview/index.html");
  await browser.until("document.querySelector('#revision')?.href");
  assert.match(await browser.evalOrNull("getComputedStyle(document.querySelector('#revision'), '::after').content"), /internet/i);
  await browser.until("document.fonts.ready.then(() => [...document.fonts].some(f => f.status === 'loaded'))");
  assert.deepEqual(browser.errors, []);
  await browser.evalOrNull("document.querySelector('.actions a[href=\"#process\"]').click(), true");
  await browser.until("location.hash === '#process'", "Process destination");
  const evidence = "[...document.querySelectorAll('details.evidence')].find(d => /arrival order/.test(d.textContent))";
  assert.equal(await browser.evalOrNull(evidence + ".checkVisibility()"), true);
  assert.equal(await browser.evalOrNull(evidence + ".querySelector('blockquote').checkVisibility()"), false);
  await browser.evalOrNull(evidence + ".querySelector('summary').click(), true");
  assert.match(await browser.evalOrNull(evidence + ".querySelector('blockquote').innerText"), /^RETROSPECTIVE\.md:41\n.*waiting-car arrival order/);
  assert.equal(await browser.evalOrNull(evidence + ".querySelector('blockquote').checkVisibility()"), true);
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8" }).trim();
  assert.match(await browser.evalOrNull(evidence + ".querySelector('a').href"), new RegExp("/blob/" + head + "/RETROSPECTIVE\\.md\\?plain=1#L41$"));
  assert.match(await browser.evalOrNull("getComputedStyle(" + evidence + ".querySelector('a'), '::after').content"), /internet/i);
  assert.match(await browser.evalOrNull(evidence + ".querySelector('small').innerText"), new RegExp("^Process \\d{4}-\\d\\d-\\d\\d / " + head.slice(0, 7) + "$"));
  const p1 = "[...document.querySelectorAll('details.evidence')].find(d => /P1/.test(d.textContent))";
  assert.equal(await browser.evalOrNull(p1 + ".querySelector('small').innerText"), "Capture 2026-12-11 / 66a6c80");
  assert.deepEqual(browser.blocked, []);
  const player = base + "site/";
  await open(browser, player, "player.html?run=s1_main#step=5&src=SPEC.md:61:r;ada/src/system/road_controller.adb:92:c&tab=1");
  assert.deepEqual(browser.blocked, []);
  await browser.until("document.querySelector('.src-text .hljs-keyword')?.innerText", "highlighted Ada");
  assert.doesNotMatch(await browser.evalOrNull("getComputedStyle(document.querySelector('#files a'), '::after').content"), /internet/i);
  assert.match(await browser.evalOrNull("getComputedStyle(document.querySelector('.src-github'), '::after').content"), /internet/i);
  await browser.evalOrNull("document.querySelector('.src-pick').click()");
  await browser.until("document.querySelector('.src-md pre.mermaid svg')?.getBoundingClientRect().width > 0", "SPEC diagram");
  await replaysToEnd(browser, "s1_main.actual.txt");
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
  for (const section of ["overview", "site"]) {
    assert.ok(server.requests.includes("GET " + PREFIX + section + "/version.json"));
  }
});

const STUBS = { "simulation/s3-race/": 304, "simulation/s5-wait/": 305, "verification/": 307,
  "process/metrics/": 309, "process/people/": 310, "process/retrospectives/": 311, "process/corrections/": 312,
  "process/give-up/": 313, "process/verified/": 318, "about/": 319, "demonstration/": 320 };

test("offline report serves every planned page and resolves every report link", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-links-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  for (const page of ["overview/", ...Object.keys(STUBS)]) {
    await browser.go(base + page);
    await browser.until("!!document.querySelector('footer nav')", "report navigation of " + page);
    if (STUBS[page]) assert.match(await browser.evalOrNull("document.querySelector('main').innerText"), new RegExp("Planned in #" + STUBS[page] + "\\b"));
    const links = await browser.evalOrNull("Array.from(document.querySelectorAll('a[href]'), a => a.href)");
    for (const link of links.filter(link => link.startsWith(base))) {
      const url = new URL(link);
      url.hash = "";
      assert.equal((await fetch(url)).status, 200, page + " links to " + link);
    }
  }
  assert.deepEqual(browser.errors, []);
});
