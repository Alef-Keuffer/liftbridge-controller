"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, PREFIX, open, pick, replaysToEnd, staticSite, skip, chooseTheme } = require("../build/harness.js");
const { FULL, PULL_REQUEST, offlineBuild } = require("../build/lint/lint.js");

const MAX_BAND_REM = 7;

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

const LANGUAGES = { ada: "Ada/SPARK", java: "Java", rust: "Rust" };
const captured = file => JSON.parse(fs.readFileSync(path.join(REPO, "site", "runs", file + ".json"), "utf8"));

// Verifies: S1
test("Overview presents the three implementations equally, selects Ada/SPARK and cites each number from the capture", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  }, browser.session);
  await openOverview(browser, base);
  const summary = captured("summary");
  const indexes = summary.implementations.map(row => captured(row.dir + "index"));
  assert.deepEqual(await browser.evalOrNull("Array.from(document.querySelectorAll('#results tr'), row => row.innerText.split(/\\s+/))"),
    summary.implementations.map(({ name, scenarios }) => [LANGUAGES[name],
      scenarios.tracecheck + "/" + scenarios.total, scenarios.safetycheck + "/" + scenarios.total]));
  const runs = indexes.map(index => index.scenarios.reduce((sum, scenario) => sum + scenario.runs, 0));
  const scenarios = new Set(indexes.flatMap(index => index.scenarios.map(scenario => scenario.name)));
  const facts = await browser.evalOrNull("document.querySelector('#facts').innerText");
  assert.match(facts, new RegExp(indexes.length + "\\s+implementations"));
  assert.match(facts, new RegExp(scenarios.size + "\\s+distinct scenarios"));
  assert.match(facts, new RegExp(runs.reduce((a, b) => a + b) + "\\s+captured runs"));
  summary.implementations.forEach(({ name }, i) => assert.ok(facts.includes(LANGUAGES[name] + " " + runs[i]), name));
  assert.ok(facts.includes(summary.date + " / " + summary.sha.slice(0, 7)));
  const picker = "Array.from(document.querySelectorAll('#implementations button'), b => b.textContent + ' ' + b.getAttribute('aria-pressed'))";
  assert.deepEqual(await browser.evalOrNull(picker), ["Ada/SPARK true", "Java false", "Rust false"]);
  assert.equal(await browser.evalOrNull("document.querySelector('#replay').href"), base + "site/player.html?run=s1_main");
  for (const [index, name] of [[1, "java"], [2, "rust"], [0, "ada"]]) {
    await browser.evalOrNull(`document.querySelectorAll('#implementations button')[${index}].click(), true`);
    await browser.until(`document.querySelectorAll('#implementations button')[${index}].getAttribute('aria-pressed') === 'true'`, name);
    const replay = base + "site/player.html?run=s1_main" + (name === "ada" ? "" : "&impl=" + name);
    await browser.until(`document.querySelector('#replay').href === ${JSON.stringify(replay)}`, name + " replay link");
    assert.match(await browser.evalOrNull("document.querySelector('#event').textContent"), /In\(Span, Raised\)/);
    assert.equal((await browser.evalOrNull(picker)).filter(state => state.endsWith("true")).length, 1);
  }
  assert.deepEqual(browser.errors, []);
});

const CRITERIA = ["Requirements specification quality", "Design specification quality", "Test specification quality",
  "Working solution, consistent with specs, passing the tests", "Agent context files and logs", "Retrospective",
  "Oral discussion and weekly progress"];
const DELIVERABLES = ["SPEC.md", "TEST.md", "Code and tests", "Agent files", "Retrospective"];

test("Overview maps each assessment criterion and deliverable to its page and evidence and leads to every report page", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await openOverview(browser, base);
  const rows = await browser.evalOrNull(`Array.from(document.querySelectorAll('#assessment tbody tr'), row => ({
    criterion: row.cells[0].innerText, deliverable: row.cells[1].innerText,
    pages: Array.from(row.cells[2].querySelectorAll('a'), a => a.href),
    evidence: Array.from(row.cells[3].querySelectorAll('a'), a => a.href),
  }))`);
  assert.deepEqual(rows.map(row => row.criterion), CRITERIA);
  for (const deliverable of DELIVERABLES) assert.ok(rows.some(row => row.deliverable.includes(deliverable)), deliverable);
  for (const row of rows) {
    assert.ok(row.pages.length && row.pages.every(href => href.startsWith(base)), row.criterion + " page");
    assert.ok(row.evidence.length, row.criterion + " evidence");
  }
  assert.doesNotMatch(await browser.evalOrNull("document.querySelector('#assessment').innerText"), /%/);
  const links = await browser.evalOrNull("Array.from(document.querySelectorAll('main a'), a => a.href)");
  for (const page of ["simulation/", "specification/", "verification/", "process/", "about/"]) {
    assert.ok(links.includes(base + page), page);
  }
  for (const jump of ["#verification", "#process"]) assert.ok(links.includes(base + "overview/index.html" + jump), jump);
});

const ABOUT = ["Execution data", "Computed statistics", "Review of historical claims", "AI assistance",
  "Student authorship", "Inspect and reproduce the evidence"];

test("About this site explains the evidence and cites the capture's revision and commands", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.go(base + "about/");
  await browser.until("!!document.querySelector('#capture[href]')", "About capture");
  assert.deepEqual(await browser.evalOrNull("Array.from(document.querySelectorAll('main h2'), h => h.textContent)"), ABOUT);
  const summary = captured("summary");
  assert.equal(await browser.evalOrNull("document.querySelector('#capture').textContent"),
    summary.date + " / " + summary.sha.slice(0, 7));
  assert.match(await browser.evalOrNull("document.querySelector('#capture').href"), new RegExp("/commit/" + summary.sha + "$"));
  assert.deepEqual(await browser.evalOrNull("Array.from(document.querySelectorAll('#commands code'), c => c.textContent)"),
    summary.implementations.map(({ name, command }) => "cd " + name + " && " + command.text));
  const revision = await browser.evalOrNull("document.querySelector('[data-revision]').dataset.revision");
  const date = execFileSync("git", ["show", "-s", "--format=%cs", revision], { cwd: REPO, encoding: "utf8" }).trim();
  assert.equal(await browser.evalOrNull("document.querySelector('#process').textContent"), date + " / " + revision.slice(0, 7));
  for (const href of await browser.evalOrNull("Array.from(document.querySelectorAll('a[data-process]'), a => a.href)")) {
    assert.ok(href.includes("/blob/" + revision + "/"), href);
  }
  assert.deepEqual(browser.errors, []);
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
    for (const file of ["site/player.html", "compare/index.html", "traceability/", "verification/model.html", "specification/index.html#src=SPEC.md:1:r", "specification/index.html#src=TEST.md:1:r"]) {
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
      : ["Scenarios passed per check ↓", "Replay S1 →", "Process ↓", "Ada/SPARK", "Java", "Rust", "Play", "S1 event"];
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
  const { browser, base } = await staticSite(t, offlineBuild());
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
  assert.match(await browser.evalOrNull("getComputedStyle(document.querySelector('#revision'), '::after').content"), /↗/);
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
  assert.deepEqual(await browser.evalOrNull("[..." + evidence + ".querySelectorAll(':scope > a')].map(a => a.innerText)"),
    ["Line 41 on GitHub", "Read in context"]);
  assert.match(await browser.evalOrNull(evidence + ".querySelector(':scope > a').href"), new RegExp("/blob/" + head + "/RETROSPECTIVE\\.md\\?plain=1#L41$"));
  assert.match(await browser.evalOrNull("getComputedStyle(" + evidence + ".querySelector(':scope > a'), '::after').content"), /↗/);
  assert.match(await browser.evalOrNull(evidence + ".querySelector('small').innerText"), new RegExp("^Process \\d{4}-\\d\\d-\\d\\d / " + head.slice(0, 7) + "$"));
  const p1 = "[...document.querySelectorAll('details.evidence')].find(d => /P1/.test(d.textContent))";
  assert.equal(await browser.evalOrNull(p1 + ".querySelector('small').innerText"), "Capture 2026-12-11 / 66a6c80");
  assert.deepEqual(browser.blocked, []);
  const player = base + "site/";
  await open(browser, player, "player.html?run=s1_main#step=5&src=SPEC.md:61:r;ada/src/system/road_controller.adb:92:c&tab=1");
  assert.deepEqual(browser.blocked, []);
  await browser.until("document.querySelector('.src-text .hljs-keyword')?.innerText", "highlighted Ada");
  assert.doesNotMatch(await browser.evalOrNull("getComputedStyle(document.querySelector('#files a'), '::after').content"), /↗/);
  assert.match(await browser.evalOrNull("getComputedStyle(document.querySelector('.src-github'), '::after').content"), /↗/);
  await browser.evalOrNull("document.querySelector('.src-pick').click()");
  await browser.until("document.querySelector('.src-md pre.mermaid svg')?.getBoundingClientRect().width > 0", "SPEC diagram");
  await replaysToEnd(browser, "s1_main.actual.txt");
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
  for (const section of ["overview", "site"]) {
    assert.ok(server.requests.includes("GET " + PREFIX + section + "/version.json"));
  }
});

// Site polish, Q2a, defect 2
test("offline Overview evidence reads in context: SPEC.md and TEST.md in the inspector's rendered view, RETROSPECTIVE.md on Retrospectives", { skip }, async t => {
  const { browser, base } = await staticSite(t, offlineBuild());
  const follow = async (selector) => {
    await browser.go(base + "overview/index.html");
    await browser.until("!!document.querySelector('#revision')", "Overview capture");
    await browser.evalOrNull("location.href = " + selector + ".href, true");
  };
  const control = (text) => "[...document.querySelectorAll('details.evidence')].find(d => d.textContent.includes(" + JSON.stringify(text) + "))";
  const drawer = "(() => { const d = document.querySelector('.src-drawer'); return d && !d.hidden && d.querySelector('.src-where').textContent + ' ' + d.querySelector('[aria-pressed=true], .on')?.textContent; })()";
  await follow(control("Read property P1") + ".querySelector(':scope > a:last-child')");
  await browser.until(drawer + "?.startsWith('SPEC.md:61')", "SPEC.md:61 in the inspector");
  await browser.until("!!document.querySelector('.src-md')?.checkVisibility()", "SPEC.md rendered");
  await follow(control("Read the review findings") + ".querySelector(':scope > a:last-child')");
  await browser.until("document.readyState === 'complete' && location.pathname.endsWith('/process/retrospectives/')", "Retrospectives");
  assert.equal(await browser.evalOrNull("location.hash"), "#agents-mistakes-and-how-they-were-caught");
  assert.equal(await browser.evalOrNull("!!document.getElementById('agents-mistakes-and-how-they-were-caught')"), true);
  for (const [name, line] of [["SPEC.md", 1], ["TEST.md", 1]]) {
    await follow("[...document.querySelectorAll('#assessment a')].find(a => a.innerText === 'Captured " + name + "')");
    await browser.until(drawer + "?.startsWith('" + name + ":" + line + "')", name + " in the inspector");
  }
  await browser.go(base + "overview/index.html");
  await browser.until("[...document.querySelectorAll('#assessment a')].find(a => a.innerText === 'Capture summary')?.getAttribute('href') === '#facts'", "the capture summary linking to #facts");
});

// Site polish, defect 19
test("Overview leaves no large empty band before Assessment, at every lint viewport", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  for (const viewport of FULL) {
    await browser.send("Emulation.setDeviceMetricsOverride", viewport, browser.session);
    await openOverview(browser, base);
    const band = await browser.evalOrNull("(document.querySelector('#assessment .label').getBoundingClientRect().top" +
      " - document.querySelector('#assessment').previousElementSibling.lastElementChild.getBoundingClientRect().bottom)" +
      " / parseFloat(getComputedStyle(document.documentElement).fontSize)");
    assert.ok(band <= MAX_BAND_REM, viewport.width + "×" + viewport.height + ": " + band + " rem");
  }
});

const PLANNED = ["simulation/s3-race/", "simulation/s5-wait/", "verification/", "process/metrics/", "process/people/",
  "process/retrospectives/", "process/corrections/", "process/give-up/", "process/verified/", "about/", "demonstration/"];

test("offline report serves every planned page and resolves every report link", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-links-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  for (const page of ["overview/", ...PLANNED]) {
    await browser.go(base + page);
    await browser.until("!!document.querySelector('footer nav')", "report navigation of " + page);
    const links = await browser.evalOrNull("Array.from(document.querySelectorAll('a[href]'), a => a.href)");
    for (const link of links.filter(link => link.startsWith(base))) {
      const url = new URL(link);
      url.hash = "";
      assert.equal((await fetch(url)).status, 200, page + " links to " + link);
    }
  }
  assert.deepEqual(browser.errors, []);
});

const TABLES = [["overview/index.html", "#assessment"], ["verification/", "#criteria-title ~ .scroll"]];

// #507
test("A sticky table header sits directly under the site header, and no table header covers a row, at the PR viewports in both themes", { skip }, async t => {
  const { browser, base } = await staticSite(t, offlineBuild());
  for (const viewport of PULL_REQUEST) {
    await browser.send("Emulation.setDeviceMetricsOverride", viewport, browser.session);
    for (const theme of ["light", "dark"]) {
      const at = viewport.width + "×" + viewport.height + " " + theme;
      await browser.go(base + "process/metrics/");
      await browser.until("document.querySelectorAll('#agent-log tbody tr').length > 10", "the Metrics tables");
      await chooseTheme(browser, theme);
      const [th, header] = await browser.evalOrNull("document.querySelector('#agent-log tbody tr:nth-child(10)').scrollIntoView();" +
        " [document.querySelector('#agent-log thead th').getBoundingClientRect().top," +
        " Math.max(0, document.querySelector('header').getBoundingClientRect().bottom)]");
      assert.ok(Math.abs(th - header) < 2, at + ": the header row at " + th + ", the site header ending at " + header);

      for (const [page, table] of TABLES) {
        await browser.go(base + page);
        await browser.until("document.querySelector('" + table + " tbody tr')?.offsetHeight > 0 && document.querySelector('#theme')", page);
        await chooseTheme(browser, theme);
        const covered = await browser.evalOrNull(`(() => {
          const table = document.querySelector('${table} table');
          scrollTo(0, scrollY + table.getBoundingClientRect().top + table.offsetHeight / 3);
          const head = table.querySelector('thead th').getBoundingClientRect();
          return [...table.querySelectorAll('tbody tr')].map(r => r.getBoundingClientRect())
            .filter(r => head.bottom > r.top + 1 && head.top < r.bottom - 1).length;
        })()`);
        assert.equal(covered, 0, at + ": " + page + " rows under the table header");
      }
    }
  }
});
