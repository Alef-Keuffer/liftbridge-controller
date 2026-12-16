"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");

const REPO = path.resolve(__dirname, "..");
const SITE = path.join(REPO, "site");
const PREFIX = "/liftbridge-controller/";
const BOOKMARKS = JSON.parse(fs.readFileSync(path.join(__dirname, "bookmarks.json"), "utf8"));
const WAIT_MS = 15000;
const POLL_MS = 50;
// Navigation drops the page's context under an evaluation; any other CDP error is a failure.
const CONTEXT_LOST = /Cannot find context|context was destroyed|navigated or closed/;

function findChrome() {
  const candidates = [process.env.CHROME,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return candidates.find((c) => c && fs.existsSync(c)) || null;
}

class Browser {
  static async launch(executable) {
    if (!executable) throw new Error("no Chrome found: set CHROME to the browser's path");
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-chrome-"));
    const proc = spawn(executable, ["--headless=new", "--remote-debugging-pipe", "--no-first-run",
      "--no-default-browser-check", "--no-sandbox", "--disable-gpu", "--user-data-dir=" + profile, "about:blank"],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
    const b = new Browser(proc, profile);
    const { targetId } = await b.send("Target.createTarget", { url: "about:blank" });
    b.session = (await b.send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
    await b.send("Runtime.enable", {}, b.session);
    return b;
  }

  constructor(proc, profile) {
    this.proc = proc;
    this.profile = profile;
    this.next = 1;
    this.waiting = new Map();
    this.errors = [];
    proc.once("exit", (code, signal) => {
      this.exitError = new Error("Chrome exited with " + (signal || code));
      for (const { reject } of this.waiting.values()) reject(this.exitError);
      this.waiting.clear();
    });
    let buffer = "";
    proc.stdio[4].on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let end;
      while ((end = buffer.indexOf("\0")) >= 0) {
        const msg = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (msg.id && this.waiting.has(msg.id)) {
          const { resolve, reject } = this.waiting.get(msg.id);
          this.waiting.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        } else if (msg.method === "Emulation.virtualTimeBudgetExpired") {
          this.budgetExpired = true;
        } else if (msg.method === "Fetch.requestPaused") {
          const { requestId, request } = msg.params;
          if (new URL(request.url).origin === this.allowedOrigin) {
            this.send("Fetch.continueRequest", { requestId }, this.session);
          } else {
            this.blocked.push(request.url);
            this.send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }, this.session);
          }
        } else if (msg.method === "Runtime.exceptionThrown") {
          this.errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
        }
      }
    });
  }

  send(method, params = {}, sessionId) {
    if (this.exitError) return Promise.reject(this.exitError);
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
    });
  }

  async evalOrNull(expr) {
    let r;
    try {
      r = await this.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, this.session);
    } catch (e) {
      if (CONTEXT_LOST.test(e.message)) return null;
      throw e;
    }
    return r.exceptionDetails ? null : r.result.value;
  }

  async advancePastNextFrame() {
    const PLAYBACK_BUDGET_MS = require("../site/source-core.js").playDelay(Infinity, 1).wait + 1;
    this.budgetExpired = false;
    await this.send("Emulation.setVirtualTimePolicy", { policy: "advance", budget: PLAYBACK_BUDGET_MS }, this.session);
    await this.until(() => this.budgetExpired, "Chrome to advance past the next replay frame");
  }

  async until(expr, what, wait = WAIT_MS) {
    const end = Date.now() + wait;
    for (;;) {
      const v = typeof expr === "function" ? expr() : await this.evalOrNull(expr);
      if (v) return v;
      if (Date.now() > end) throw new Error("timed out waiting for " + (what || expr));
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  }

  // A fresh load of url, even where only its hash differs from the page shown.
  async go(url) {
    await this.send("Page.navigate", { url: "about:blank" }, this.session);
    await this.until("location.href === 'about:blank'", "a blank page");
    this.errors = [];
    await this.send("Page.navigate", { url }, this.session);
  }

  async close() {
    if (this.proc.exitCode === null && this.proc.signalCode === null) {
      const exited = new Promise((r) => this.proc.once("exit", r));
      this.proc.kill();
      await exited;
    }
    fs.rmSync(this.profile, { recursive: true, force: true, maxRetries: 5 });
  }
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

function serveStatic(root) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    server.requests.push(req.method + " " + url.pathname);
    let rel;
    try {
      rel = decodeURIComponent(url.pathname).slice(PREFIX.length);
    } catch (e) {
      if (!(e instanceof URIError)) throw e;
      rel = null;
    }
    const file = path.join(root, rel || "index.html");
    if (rel === null || !url.pathname.startsWith(PREFIX) || !file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end("not found");
      return;
    }
    if (rel === "runs/src/TEST.md") await server.testPlanReady;
    res.writeHead(200, { "Content-Type": (TYPES[path.extname(file)] || "text/plain") + "; charset=utf-8" });
    fs.createReadStream(file).pipe(res);
  });
  server.requests = [];
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const READY = {
  player: "document.querySelectorAll('#log [data-i]').length > 1",
  compare: "!document.getElementById('table').hidden",
  trace: "document.querySelectorAll('#rows tr').length > 1",
  model: "document.querySelectorAll('#stats dt').length > 0",
};
const DRAWER = "(() => { const d = document.querySelector('.src-drawer');" +
  " return d && !d.hidden ? { where: d.querySelector('.src-where').textContent," +
  " tabs: [...d.querySelectorAll('.src-tab')].map((t) => (t.classList.contains('on') ? '* ' : '') + t.querySelector('.src-pick').textContent) } : null; })()";
const SHOWN = {
  player: `({ title: document.getElementById('title').textContent,
    scenario: document.getElementById('scenarioPick').value,
    impl: document.getElementById('implLabel').hidden ? null : document.getElementById('implPick').value,
    run: document.getElementById('runLabel').hidden ? null : document.getElementById('runPick').selectedOptions[0].textContent,
    step: document.getElementById('stepcount').textContent,
    current: (document.querySelector('#log .current') || {}).textContent || null,
    verdicts: [...document.querySelectorAll('#verdicts .verdict')].map((v) => v.className.split(' ').pop() + ': ' + v.textContent),
    ids: [...document.querySelectorAll('#idChips > *')].map((c) => c.firstChild.textContent),
    drawer: ${DRAWER} })`,
  compare: `({ title: document.getElementById('title').textContent,
    scenario: document.getElementById('scenarioPick').value,
    run: document.getElementById('runLabel').hidden ? null : document.getElementById('runPick').value,
    columns: [...document.querySelectorAll('#table thead th')].map((th) => th.textContent).filter(Boolean),
    rows: document.querySelectorAll('#table tbody tr').length })`,
  trace: `({ rows: document.querySelectorAll('#rows tr').length, drawer: ${DRAWER} })`,
  model: `({ stats: [...document.querySelectorAll('#stats dt')].map((d) => d.textContent + ': ' + d.nextElementSibling.textContent) })`,
};

function pageOf(url) {
  return url.startsWith("compare") ? "compare" : url.startsWith("trace") ? "trace" : url.startsWith("model") ? "model" : "player";
}

async function open(browser, base, url) {
  await browser.go(base + url);
  return shown(browser, url);
}

async function shown(browser, url) {
  const page = pageOf(url);
  await browser.until(READY[page], page + " of " + url);
  const step = /[#&]step=(\d+)/.exec(url);
  if (page === "player" && step) await browser.until("/^(Step )?" + step[1] + " \\//.test(" + STEPCOUNT + ")", "step " + step[1] + " of " + url);
  if (url.includes("src="))await browser.until(DRAWER, "the drawer of " + url);
  await browser.until("!document.querySelector('.src-body .src-error')", "no loading source of " + url);
  return browser.evalOrNull(SHOWN[page]);
}

function addressOf(url) {
  const [rest, hash = ""] = url.split("#");
  return [rest, hash.split("&").filter(Boolean).sort()];
}

async function checkBookmarks(browser, base) {
  const failures = [];
  for (const b of BOOKMARKS.bookmarks) {
    try {
      const got = await open(browser, base, b.url);
      if (process.env.RECORD) b.shows = got;
      assert.deepEqual(got, b.shows, "shows " + JSON.stringify(got));
      const href = await browser.evalOrNull("location.href");
      assert.deepEqual(addressOf(href), addressOf(base + b.url), "the address became " + href);
      assert.deepEqual(browser.errors, [], b.url + " threw");
    } catch (e) {
      failures.push(b.url + ": " + e.message.split("\n")[0]);
    }
  }
  return failures;
}

const END = "document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })), true";
const CURRENT = "document.querySelector('#log .current').textContent";
const STEPCOUNT = "document.getElementById('stepcount').textContent";
const pick = (id, which) => "(() => { const p = document.getElementById('" + id + "');" +
  " p.value = [...p.options].find(" + which + ").value; p.dispatchEvent(new Event('change')); return true; })()";
const regexpOf = (text) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

async function replaysToEnd(browser, file) {
  await browser.evalOrNull(END);
  await assertAtEnd(browser, file);
}

async function assertAtEnd(browser, file) {
  const lines = fs.readFileSync(path.join(SITE, "runs", file), "utf8").trim().split("\n");
  assert.equal(await browser.evalOrNull(STEPCOUNT), lines.length + " / " + lines.length);
  assert.match(await browser.evalOrNull(CURRENT), regexpOf(lines.at(-1).split(" # ")[0]));
}

async function staticSite(t, root) {
  const server = await serveStatic(root);
  t.after(() => server.close());
  const browser = await Browser.launch(CHROME);
  t.after(() => browser.close());
  return { server, browser, base: "http://127.0.0.1:" + server.address().port + PREFIX };
}

const CHROME = findChrome();
const skip = CHROME ? false : (process.env.CI ? false : "no Chrome: set CHROME to run the site check");

test("the current site", { skip }, async (t) => {
  const { server, browser, base } = await staticSite(t, SITE);

  await t.test("every recorded bookmark shows its selection and evidence", async () => {
    const failures = await checkBookmarks(browser, base);
    if (process.env.RECORD) fs.writeFileSync(path.join(__dirname, "bookmarks.json"), JSON.stringify(BOOKMARKS, null, 1) + "\n");
    assert.deepEqual(failures, []);
  });

  const leave = {
    "a scenario picker": pick("scenarioPick", "(o) => o.value && !o.selected"),
    "an implementation picker": pick("implPick", "(o) => o.value && !o.selected"),
    "a scenario line's link": "(() => { document.querySelector('#rows a[href^=\"player.html\"]').click(); return true; })()",
    "the home link": "(() => { document.querySelector('a.home').click(); return true; })()",
  };
  const BACK = [
    ["player.html?run=s1_main#step=5", "a scenario picker"],
    ["player.html?run=s5_car_stays&impl=java#step=3", "an implementation picker"],
    ["player.html?run=s3_give_up_race&log=run8#step=4", "a scenario picker"],
    ["player.html?run=s1_main#step=5&src=SPEC.md:61:r;ada/src/system/road_controller.adb:92:c&tab=1", "a scenario picker"],
    ["compare.html?run=s3_give_up_race&log=run8", "a scenario picker"],
    ["trace.html#src=T5:1:s&tab=0", "a scenario line's link"],
    ["player.html?model=BrokenBarriers#step=4", "a scenario picker"],
    ["model.html", "the home link"],
  ];
  for (const [url, how] of BACK) {
    await t.test("Back after " + how + " returns to " + url, async () => {
      const recorded = BOOKMARKS.bookmarks.find((b) => b.url === url).shows;
      await open(browser, base, url);
      const there = await browser.evalOrNull("location.href");
      await browser.evalOrNull(leave[how]);
      await browser.until("location.href !== " + JSON.stringify(there) + " && document.readyState === 'complete'", "leaving " + url);
      await browser.evalOrNull("history.back(), true");
      await browser.until("location.href === " + JSON.stringify(there), "Back to " + there);
      assert.deepEqual(await shown(browser, url), recorded);
      assert.deepEqual(browser.errors, []);
    });
  }

  // Verifies: S1
  await t.test("S1 stays at its last line when the TEST.md link loads after End", async (t) => {
    server.requests = [];
    const plan = Promise.withResolvers();
    server.testPlanReady = plan.promise;
    t.after(plan.resolve);
    await open(browser, base, "player.html?run=s1_main");
    await browser.evalOrNull(END);
    plan.resolve();
    await browser.until("document.getElementById('files').textContent.includes('TEST.md row')", "TEST.md link");
    await assertAtEnd(browser, "s1_main.actual.txt");
    assert.deepEqual(server.requests.filter((r) => !r.startsWith("GET ")), []);
  });

  await t.test("S3's run 8, picked, replays alternative 3 and names its run in the address", async () => {
    server.requests = [];
    await open(browser, base, "player.html?run=s3_give_up_race");
    await browser.evalOrNull(pick("runPick", "(o) => o.textContent === 'run8'"));
    assert.match(await browser.until("location.search.includes('log=run8') && location.search"), /run=s3_give_up_race&log=run8/);
    assert.deepEqual((await shown(browser, "player.html")).verdicts, ["pass: tracecheck ✓ 3 of 4", "pass: safetycheck ✓"]);
    await replaysToEnd(browser, "s3_give_up_race.run8.actual.txt");
    assert.deepEqual(server.requests.filter((r) => !r.startsWith("GET ")), []);
  });

  await t.test("the static site has no live run", async () => {
    await browser.go(base + "player.html?run=live");
    assert.equal(await browser.until("document.getElementById('title').textContent === 'Could not load the run' && 'shown'"), "shown");
  });
});

test("a broken route fails the bookmark check", { skip }, async (t) => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-site-"));
  t.after(() => fs.rmSync(copy, { recursive: true, force: true }));
  fs.cpSync(SITE, copy, { recursive: true });
  fs.rmSync(path.join(copy, "compare.html"));
  const player = path.join(copy, "player.html");
  fs.writeFileSync(player, fs.readFileSync(player, "utf8").replace('params.get("log")', "null"));
  const { browser, base } = await staticSite(t, copy);

  const failures = await checkBookmarks(browser, base);
  assert.deepEqual(failures.map((f) => f.split(": ")[0]),
    ["player.html?run=s3_give_up_race&log=run8#step=4", "compare.html?run=s3_give_up_race&log=run8"]);
});

const BRIDGE = process.env.BRIDGE || path.join(REPO, "ada", "bin", "bridge_main");
const UNLISTED_SCENARIO = "boat 1 at 0\ncar 1 at 2000\n";
const LIVE_WAIT_MS = 120000;
const LIVE_SETUP_MS = 30000;

function serveLive() {
  const code = "import sys, serve\ns = serve.make_server(0, sys.argv[1])\nprint(s.server_address[1], flush=True)\ns.serve_forever()";
  const proc = spawn("python3", ["-c", code, BRIDGE], { cwd: SITE, stdio: ["ignore", "pipe", "inherit"] });
  return new Promise((resolve, reject) => {
    let out = "";
    proc.stdout.on("data", (d) => {
      out += d;
      if (out.includes("\n")) resolve({ proc, port: Number(out.split("\n")[0]) });
    });
    proc.once("exit", (c) => reject(new Error("serve.py exited with " + c)));
  });
}

const liveSkip = skip || (fs.existsSync(BRIDGE) ? false : "no " + BRIDGE + ": run `alr build` in ada/ to smoke-test live mode");

// Verifies: D8, D10
test("the live form plays an ad-hoc scenario with its safetycheck verdict only", { skip: liveSkip, timeout: LIVE_WAIT_MS + LIVE_SETUP_MS }, async (t) => {
  const live = await serveLive();
  t.after(() => live.proc.kill());
  const browser = await Browser.launch(CHROME);
  t.after(() => browser.close());
  assert.equal(execFileSync("python3", ["-c", "import serve; print(serve.LOOPBACK_ONLY_HOST)"], { cwd: SITE }).toString().trim(), "127.0.0.1");

  const base = "http://127.0.0.1:" + live.port + "/";
  await browser.go(base + "live");
  await browser.until("document.getElementById('scenario')", "the live form");
  await browser.evalOrNull("document.getElementById('scenario').value = " + JSON.stringify(UNLISTED_SCENARIO) + "; document.querySelector('form button').click(), true");
  await browser.until("location.href === " + JSON.stringify(base + "player.html?run=live") + " && " + READY.player, "the live run", LIVE_WAIT_MS);

  const got = await shown(browser, "player.html?run=live");
  assert.equal(got.scenario, "live");
  assert.deepEqual(got.verdicts, ["pass: safetycheck ✓"]);
  assert.equal(await browser.evalOrNull("document.getElementById('files').hidden && document.getElementById('compareLink').hidden"), true);
  assert.equal(await browser.evalOrNull("/expected line/.test(document.getElementById('log').textContent)"), false);
  const steps = await browser.evalOrNull("document.querySelectorAll('#log [data-i]').length");
  for (let i = 1; i < steps; i++) {
    await browser.evalOrNull("document.getElementById('next').click(), true");
    assert.equal(await browser.evalOrNull("document.querySelectorAll('#idChips > *').length"), 0, "ids at step " + i);
  }
  assert.deepEqual(browser.errors, []);
});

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
  execFileSync("python3", [path.join(__dirname, "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  const Bridge = require("../site/bridge.js");
  const SourceCore = require("../site/source-core.js");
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
  execFileSync("python3", [path.join(__dirname, "offline.py"), root]);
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

async function offlineSite(t, prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(__dirname, "offline.py"), root]);
  const site = await staticSite(t, root);
  site.browser.allowedOrigin = new URL(site.base).origin;
  site.browser.blocked = [];
  await site.browser.send("Fetch.enable", {}, site.browser.session);
  return site;
}

async function pressKey(browser, key, windowsVirtualKeyCode) {
  for (const type of ["keyDown", "keyUp"]) {
    await browser.send("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode }, browser.session);
  }
}

const TRACE_READY = "document.querySelectorAll('.trace-id').length > 0 && !document.getElementById('filter').disabled";
const SHOWN_IDS = "[...document.querySelectorAll('.trace-id:not([hidden]) h2')].map(h => h.textContent)";
const TRACE_IDS = JSON.parse(fs.readFileSync(path.join(SITE, "runs/ids.json"), "utf8"));
const runIdsOf = (name, file) => {
  const data = JSON.parse(fs.readFileSync(path.join(SITE, "runs", name + ".json"), "utf8"));
  return data.runs.find((r) => r.file === file).ids;
};

test("Traceability follows P1, T5 and T6 to their captured steps and back offline", { skip }, async t => {
  const { browser, base } = await offlineSite(t, "bridge-offline-trace-");
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "traceability/index.html#q=P1%20T5%20T6");
  await browser.until(TRACE_READY, "the trace page");
  assert.deepEqual(await browser.evalOrNull(SHOWN_IDS), ["P1", "T5", "T6"]);
  assert.equal(await browser.evalOrNull("document.getElementById('filter').value"), "P1 T5 T6");
  assert.equal(await browser.evalOrNull("document.querySelector('header [aria-current]')"), null, "Traceability is no report section yet");
  assert.match(await browser.evalOrNull("document.getElementById('counts').textContent"),
    /Transitions: \d+ of \d+ exercised by a scenario line/);
  for (const id of ["P1", "T5", "T6"]) {
    const card = `document.getElementById('id-${id}')`;
    const got = await browser.evalOrNull(`({
      languages: [...${card}.querySelectorAll('dt')].map(d => d.textContent),
      steps: [...${card}.querySelectorAll('.step')].map(a => [a.textContent, a.getAttribute('href')]),
      cited: ${card}.querySelectorAll('dd a').length })`);
    assert.deepEqual(got.languages, ["SPEC.md", "TLA+", "Ada", "Java", "Rust"], id);
    assert.equal(got.cited, Object.values(TRACE_IDS.ids[id]).flat().length, id);
    assert.deepEqual(got.steps, TRACE_IDS.lines[id].map(([name, file, n]) =>
      [name.split("_")[0].toUpperCase() + " line " + n, "../simulation/index.html?run=" + name + "#step=" + n]), id);
    for (const [name, file, n] of TRACE_IDS.lines[id]) assert.ok(runIdsOf(name, file)[n - 1].includes(id), id + " " + name + ":" + n);
  }
  assert.match(await browser.evalOrNull("document.querySelector('#id-T5 dd').parentElement.parentElement.textContent"), /SPARK proof/);
  assert.match(await browser.evalOrNull("document.getElementById('id-T5').textContent"), /AUnit.*JUnit.*Rust tests/s);

  await browser.evalOrNull("document.getElementById('at-T5.0').focus(), true");
  await pressKey(browser, "Enter", 13);
  await browser.until("location.pathname.endsWith('/simulation/index.html') && document.querySelector('#play:enabled')", "S5 in Simulation");
  assert.equal(await browser.evalOrNull("location.search + location.hash"), "?run=s5_car_stays#step=8");
  assert.equal(await browser.evalOrNull("document.getElementById('count').textContent"), "8 / 37");
  assert.deepEqual(await browser.evalOrNull("[...document.querySelectorAll('#ids .idchip-link')].map(a => a.textContent)"), ["T5"]);
  await browser.evalOrNull("history.back(), true");
  await browser.until("location.pathname.endsWith('/traceability/index.html') && document.activeElement?.id === 'at-T5.0'", "focus back on S5 line 8");
  assert.deepEqual(await browser.evalOrNull(SHOWN_IDS), ["P1", "T5", "T6"]);

  await browser.go(base + "simulation/index.html?run=s5_car_stays#step=10");
  await browser.until("document.querySelector('#play:enabled')", "S5 line 10");
  await browser.evalOrNull("document.querySelector('#ids .idchip-more').click(), true");
  await browser.evalOrNull("document.querySelector('.idpop .idpop-trace').click(), true");
  await browser.until(TRACE_READY + " && location.hash === '#q=T6&at=T6.0' && document.activeElement?.id === 'at-T6.0'", "T6's evidence at S5 line 10");
  assert.deepEqual(await browser.evalOrNull(SHOWN_IDS), ["T6"]);
  assert.ok(await browser.evalOrNull("[...document.querySelectorAll('#id-T6 .step')].some(a => a.getAttribute('href') === '../simulation/index.html?run=s5_car_stays#step=10')"));
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});

test("Traceability lists only matched lines and keeps ids with no captured match", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.go(base + "traceability/index.html");
  await browser.until(TRACE_READY, "the trace page");
  const links = await browser.evalOrNull("[...document.querySelectorAll('.step')].map(a => [a.closest('.trace-id').querySelector('h2').textContent, a.getAttribute('href')])");
  assert.equal(links.length, Object.values(TRACE_IDS.lines).flat().length);
  for (const [id, href] of links) {
    const url = new URL(href, "http://x/simulation/");
    const name = url.searchParams.get("run"), log = url.searchParams.get("log");
    const n = Number(/step=(\d+)/.exec(url.hash)[1]);
    assert.ok(runIdsOf(name, name + (log ? "." + log : "") + ".actual.txt")[n - 1].includes(id), id + " " + href);
  }
  const unexercised = require("../site/source-core.js").traceIds(TRACE_IDS).filter((id) => !(TRACE_IDS.lines[id] || []).length);
  assert.equal(await browser.evalOrNull("[...document.querySelectorAll('.trace-id')].filter(c => !c.querySelector('.step')).length"), unexercised.length);
  await browser.evalOrNull("{ const f = document.getElementById('filter'); f.value = 'T35'; f.dispatchEvent(new Event('input')); } true");
  assert.deepEqual(await browser.evalOrNull(SHOWN_IDS), ["T35"]);
  assert.match(await browser.evalOrNull("document.querySelector('#id-T35 .steps').textContent"), /No captured line exercises T35; cited by /);
  assert.equal(await browser.evalOrNull("location.hash"), "#q=T35");
  await browser.evalOrNull("{ const f = document.getElementById('filter'); f.value = 'Q9'; f.dispatchEvent(new Event('input')); } true");
  assert.deepEqual(await browser.evalOrNull(SHOWN_IDS), []);
  assert.equal(await browser.evalOrNull("document.getElementById('shown').textContent"), "No id matches “Q9”");
  assert.deepEqual(browser.errors, []);
});

test("Traceability opens old trace bookmarks, inspects side by side or focused, and returns by keyboard offline", { skip }, async t => {
  const { browser, base } = await offlineSite(t, "bridge-offline-trace-insp-");
  const bookmark = BOOKMARKS.bookmarks.find((b) => b.url.startsWith("trace.html"));
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "traceability/index.html#" + bookmark.url.split("#")[1]);
  await browser.until(TRACE_READY + " && document.querySelectorAll('.src-pane').length === 3", "T5 side by side from the classic bookmark");
  assert.deepEqual(await browser.evalOrNull("[...document.querySelectorAll('.src-pane-head a.src-where')].map(w => w.textContent)"),
    require("../site/source-core.js").sideBySide(TRACE_IDS.ids.T5, TRACE_IDS.kinds).map((p) => p.path + ":" + p.line + " ↗"));
  assert.ok(await browser.evalOrNull(`(() => {
    const dr = document.querySelector('.src-drawer').getBoundingClientRect();
    const card = document.querySelector('.trace-id').getBoundingClientRect();
    return dr.left > 0 && card.right <= dr.left && card.width > 300 && document.documentElement.scrollWidth <= innerWidth;
  })()`), "the ids stay readable beside the inspector");
  await browser.evalOrNull("document.querySelector('.src-close').click(), true");
  await browser.until("document.querySelector('.src-drawer').hidden", "closed");
  assert.equal(await browser.evalOrNull("location.hash"), "");

  await browser.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.evalOrNull("{ const f = document.getElementById('filter'); f.value = 'T5'; f.dispatchEvent(new Event('input')); } true");
  assert.equal(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), true);
  await browser.evalOrNull("document.querySelector('#id-T5 dd a').focus(), true");
  await pressKey(browser, "Enter", 13);
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-md .src-on, .src-drawer:not([hidden]) .src-line')", "SPEC.md at T5");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "SPEC.md:350");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-rev').textContent"), "Capture 2026-12-11 · 66a6c80");
  assert.ok(await browser.evalOrNull(`(() => {
    const dr = document.querySelector('.src-drawer').getBoundingClientRect();
    return dr.left === 0 && dr.width === innerWidth && dr.height === innerHeight;
  })()`), "focused view on a phone");
  await pressKey(browser, "Escape", 27);
  await browser.until("document.querySelector('.src-drawer').hidden", "closed by Escape");
  assert.equal(await browser.evalOrNull("document.activeElement.textContent"), "SPEC.md:350");
  assert.equal(await browser.evalOrNull("location.hash"), "#q=T5");
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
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
    for (const file of ["site/player.html", "compare/index.html", "traceability/index.html", "site/model.html", "site/runs/src/SPEC.md", "site/runs/src/TEST.md"]) {
      assert.ok(footer.includes(base + file), file);
      assert.equal((await fetch(base + file)).status, 200);
    }
    assert.ok(footer.includes("https://alef-keuffer.github.io/liftbridge-controller/classic/"));
  }
});

async function chooseTheme(browser, value) {
  await browser.evalOrNull(`document.querySelector('#theme').value = '${value}';
    document.querySelector('#theme').dispatchEvent(new Event('change'))`);
}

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
  execFileSync("python3", [path.join(__dirname, "offline.py"), root]);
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
const sendKey = async (browser, key, windowsVirtualKeyCode) => {
  for (const type of ["keyDown", "keyUp"]) {
    await browser.send("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode }, browser.session);
  }
};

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
  execFileSync("python3", [path.join(__dirname, "offline.py"), root]);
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

const modelCapture = (file) => JSON.parse(fs.readFileSync(path.join(SITE, "runs", file), "utf8"));
const MODEL_SHOWN = `(() => {
  const get = id => document.getElementById(id);
  return { demo: get('demoPick').value, kind: get('kind').textContent, count: get('count').textContent,
    action: get('action').textContent, indications: get('indications').textContent,
    changes: get('changes').textContent, verdict: get('verdict').hidden ? null : get('verdict').textContent,
    controllers: [...document.querySelectorAll('#controllers h3')].map(h => h.textContent) };
})()`;

// Verifies: P1, J2
test("Model checking steps through TLC witnesses and the BrokenBarriers counterexample offline", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(__dirname, "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  const run = modelCapture("model.json");
  const catalog = modelCapture("model/index.json");
  const ready = "document.querySelector('#step')?.disabled === false";
  const escape = async () => {
    for (const type of ["keyDown", "keyUp"]) {
      await browser.send("Input.dispatchKeyEvent", { type, key: "Escape", windowsVirtualKeyCode: 27 }, browser.session);
    }
    await browser.until("document.querySelector('.src-drawer')?.hidden === true", "return from the source");
  };

  await browser.go(base + "verification/model.html");
  await browser.until(ready, "the first demo");
  const listed = await browser.evalOrNull(`({
    stats: [...document.querySelectorAll('#stats dt')].map(d => d.textContent + ': ' + d.nextElementSibling.textContent),
    invariants: [...document.querySelectorAll('#invariants a')].map(a => [a.textContent, a.href]),
    properties: [...document.querySelectorAll('#properties a')].map(a => a.textContent),
    revision: document.getElementById('modelRevision').textContent,
    trace: document.getElementById('traceRevision').textContent,
    demos: [...document.getElementById('demoPick').options].map(o => o.value) })`);
  assert.ok(listed.stats.includes("Distinct states: " + run.distinct.toLocaleString("en-GB")), listed.stats.join());
  assert.ok(listed.stats.includes("Verdict: No error found"));
  assert.deepEqual(listed.invariants.map(([name]) => name), run.invariants.map((i) => i.name));
  assert.deepEqual(listed.properties, run.properties.map((p) => p.name));
  for (const [name, href] of listed.invariants) {
    assert.ok(href.includes("/blob/" + run.sha + "/model/LiftBridge.tla#L"), name);
  }
  assert.match(listed.revision, new RegExp(run.date + " .*" + run.sha.slice(0, 7)));
  assert.match(listed.trace, new RegExp(catalog.sha.slice(0, 7)));
  assert.deepEqual(listed.demos, catalog.demos.map((d) => d.demo));
  assert.equal(await browser.evalOrNull("document.querySelector('header [aria-current]')?.textContent"), "Verification");
  for (const [width, height] of [[360, 740], [390, 844], [1366, 650], [1366, 768], [1440, 900], [1920, 1080]]) {
    await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);
    assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), "overflow at " + width);
  }

  await browser.evalOrNull("[...document.querySelectorAll('#invariants a')].find(a => a.textContent === 'Inv_Phys_P1').click()");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "Inv_Phys_P1 source");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "model/LiftBridge.tla:" +
    run.invariants.find((i) => i.name === "Inv_Phys_P1").line);
  await escape();

  for (const demo of catalog.demos) {
    const trace = modelCapture("model/" + demo.demo + ".json");
    await browser.go(base + "verification/model.html?demo=" + demo.demo);
    await browser.until(ready, demo.demo);
    const seen = await browser.evalOrNull(`(() => {
      const seen = [];
      document.getElementById('reset').click();
      for (;;) {
        seen.push(${MODEL_SHOWN});
        if (document.getElementById('step').disabled) return seen;
        document.getElementById('step').click();
      }
    })()`);
    const last = trace.steps.length - 1;
    assert.equal(seen.length, trace.steps.length, demo.demo);
    assert.deepEqual(seen.map((s) => s.action), trace.steps.map((s) => s.action), demo.demo);
    assert.equal(seen.at(-1).count, last + " / " + last);
    assert.deepEqual(seen[0].controllers, ["Road", "River", "Span"]);
    const verdict = demo.kind === "mutant" ? " fails at step " + last : " breaks at step " + last + ": the unchanged model reaches this behaviour";
    assert.deepEqual(seen.map((s) => s.verdict), [...Array(last).fill(null), demo.invariant + verdict], demo.demo);
    assert.match(seen[0].kind, demo.kind === "mutant" ? /Mutant model/ : /Witness .*unchanged model/, demo.demo);
    if (demo.demo === "BoatPasses") {
      assert.match(seen.at(-1).indications, /Span raised · Boat signal green · Boat in channel/);
    }
    if (demo.demo === "SpanFault") {
      assert.match(seen.at(-1).changes, /spanCtrl "Raising" → "Fault"/);
      assert.match(seen.at(-1).indications, /Span down/);
    }
    if (demo.demo === "BrokenBarriers") {
      const broken = seen.findIndex((s) => s.action === "T3_BrokenRevokeOpen");
      assert.match(seen[broken].kind, /Mutated action/);
      assert.match(seen[broken].changes, /spanInbox <<>> → <<"ReleaseRoad">>/);
      assert.match(seen[broken].indications, /Road green · Barrier up · Span down/);
      assert.match(seen.at(-1).indications, /Road green · Barrier up · Span rising/);
      assert.match(seen.at(-1).changes, /hwSpanPos "Down" → "Raising"/);
    }
  }

  await browser.go(base + "verification/model.html?demo=BrokenBarriers#step=4");
  await browser.until(ready + " && document.getElementById('count').textContent === '4 / 6'", "the bookmarked step");
  const actionHref = await browser.evalOrNull("document.querySelector('#action a').href");
  assert.ok(actionHref.includes("/blob/" + catalog.sha + "/model/demos/BrokenBarriers.tla#L15"), actionHref);
  await browser.evalOrNull("document.querySelector('#action a').click()");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "the mutated action's source");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "model/demos/BrokenBarriers.tla:15");
  assert.match(await browser.evalOrNull("location.hash"), /step=4/);
  await escape();
  assert.deepEqual(await browser.evalOrNull("[document.getElementById('demoPick').value, document.getElementById('count').textContent, document.activeElement.textContent]"),
    ["BrokenBarriers", "4 / 6", "T3_BrokenRevokeOpen"]);
  await browser.go(base + "verification/model.html?demo=BrokenBarriers#step=4");
  await browser.until(ready + " && document.getElementById('count').textContent === '4 / 6'", "the same step on reload");
  assert.equal(await browser.evalOrNull("!!document.querySelector('.src-drawer:not([hidden])')"), false);
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});

const SPEC_LINES = fs.readFileSync(path.join(SITE, "runs/src/SPEC.md"), "utf8").split("\n");
const quoted = (cell) => cell.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/\*\*?/g, "");
const SPEC_CARDS = ["J1", "J2", "C1", "D1", "D2", "D3", "D4", "D5", "P1", "D11", "P2", "P13", "D12", "D20"];

test("Specification quotes its diagrams and requirements from the captured SPEC.md offline in both themes", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-spec-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(__dirname, "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  await browser.send("Emulation.setDeviceMetricsOverride",
    { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "specification/index.html");
  await browser.until("document.body.dataset.drawn", "four diagrams");
  await chooseTheme(browser, "light");
  await browser.until("document.body.dataset.drawn === 'neutral'", "four diagrams in the light theme");

  const cards = await browser.evalOrNull(`[...document.querySelectorAll('.card')].map(c => ({
    id: c.dataset.id, cite: c.querySelector('.cite').textContent,
    cells: [...c.querySelectorAll('dd')].map(d => d.textContent) }))`);
  assert.deepEqual(cards.map(c => c.id), SPEC_CARDS);
  for (const { id, cite, cells } of cards) {
    const row = SPEC_LINES[Number(cite.split(":")[1]) - 1];
    assert.ok(row.startsWith("| " + id + " |"), cite + " holds " + id);
    assert.deepEqual(cells, row.slice(2, -2).split(" | ").slice(1).map(quoted), id);
  }
  const protocol = await browser.evalOrNull(`[...document.querySelectorAll('#protocol li')].map(li =>
    [li.querySelector('.cite').textContent, li.querySelector('p').textContent])`);
  assert.deepEqual(protocol.map(([, text]) => text.split(" ")[0]), ["At", "Request.", "Release", "Granted", "Release", "Granted", "Fault."]);
  for (const [cite, text] of protocol) {
    assert.equal(quoted(SPEC_LINES[Number(cite.split(":")[1]) - 1].slice(2)), text, cite);
  }
  assert.equal(await browser.evalOrNull("new Set([...document.querySelectorAll('[id]')].map(e => e.id)).size === document.querySelectorAll('[id]').length"), true, "unique ids");
  const transitions = await browser.evalOrNull(`[...document.querySelectorAll('.transitions li')].map(li =>
    [li.dataset.tn, li.querySelector('.cite').textContent, li.querySelector('code').textContent])`);
  assert.deepEqual(transitions.map(([tn]) => tn), ["T3", "T4", "T5", "T6", "T11", "T12", "T35", "T20", "T13", "T14", "T15", "T16", "T17", "T34"]);
  for (const [tn, cite, text] of transitions) {
    const line = SPEC_LINES[Number(cite.split(":")[1]) - 1];
    assert.equal(line.trim(), text, tn);
    assert.match(line, new RegExp(": " + tn + "( |$)"));
  }
  const figures = await browser.evalOrNull(`[...document.querySelectorAll('figure')].map(f =>
    [f.querySelector('figcaption').textContent, f.querySelector('.cite').textContent, f.querySelector('svg')?.getBoundingClientRect().width])`);
  assert.deepEqual(figures.map(([caption]) => caption.split(" ").slice(0, 2).join(" ")), ["Figure 2.", "Figure 4.", "Figure 5.", "Figure 6."]);
  for (const [, cite, width] of figures) {
    assert.equal(SPEC_LINES[Number(cite.split(":")[1]) - 1], "```mermaid");
    assert.ok(width > 300, cite + " drawn " + width);
  }
  assert.equal(await browser.evalOrNull("document.querySelector('figure svg').textContent.includes('\\\\n')"), false, "line breaks, not \\n");
  assert.match(await browser.evalOrNull("document.querySelector('figure svg .edgeLabel p').innerHTML"), /↓<br>↑/);
  const key = (k, code) => sendKey(browser, k, code);
  const lit = "[...document.querySelectorAll('figure[data-figure=Road] .lit')].map(e => e.tagName)";
  assert.deepEqual(await browser.evalOrNull(lit), []);
  await browser.evalOrNull("document.querySelector('[data-id=D5] .cite').focus(), true");
  const reached = [];
  for (let i = 0; i < 3; i++) {
    await key("Tab", 9);
    reached.push(await browser.evalOrNull("document.activeElement.getAttribute('aria-label') || document.activeElement.textContent"));
  }
  assert.deepEqual(reached.slice(1), ["SPEC.md:336", "SPEC.md:345"], "the M1 diagram region, its caption, then T3");
  assert.match(reached[0], /^Figure 4\. .*scrollable$/);
  assert.equal(await browser.evalOrNull("getComputedStyle(document.activeElement).outlineStyle !== 'none'"), true, "visible focus");
  assert.deepEqual((await browser.evalOrNull(lit)).sort(), ["g", "path"], "T3's arrow and label lit");
  assert.match(await browser.evalOrNull("document.querySelector('figure[data-figure=Road] g.lit').textContent"), /^T3 Revoke/);
  await key("Enter", 13);
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-md .src-on')", "T3 in the captured SPEC.md");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), transitions[0][1]);
  assert.equal(await browser.evalOrNull("document.querySelector('.src-rev').textContent"), "Capture 2026-12-11 · 66a6c80");
  await key("Escape", 27);
  await browser.until("document.querySelector('.src-drawer').hidden", "closed by Escape");
  assert.equal(await browser.evalOrNull("document.activeElement.closest('li').dataset.tn"), "T3");

  for (const [theme, width] of [["dark", 1366], ["light", 360], ["dark", 360]]) {
    await browser.send("Emulation.setDeviceMetricsOverride", { width, height: 740, deviceScaleFactor: 1, mobile: false }, browser.session);
    await chooseTheme(browser, theme);
    await browser.until("document.body.dataset.drawn === '" + (theme === "dark" ? "dark" : "neutral") + "'", theme + " diagrams");
    const ratios = await browser.evalOrNull(`(() => {
      const ctx = document.createElement('canvas').getContext('2d');
      const paper = getComputedStyle(document.documentElement).backgroundColor;
      function luminance(color) {
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data.slice(0, 3);
        const linear = v => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4;
        return .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);
      }
      const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
      return [...document.querySelectorAll('figure svg')].map(s => {
        const node = s.querySelector('g.node:has(.nodeLabel)');
        const edge = s.querySelector('g.edgeLabel:has(rect, .labelBkg) :is(p, span)');
        const behind = getComputedStyle(edge.closest('.labelBkg') || edge.closest('g.edgeLabel').querySelector('rect')).backgroundColor;
        return [contrast(getComputedStyle(node.querySelector('.nodeLabel')).color, getComputedStyle(node.querySelector('rect, path')).fill),
          contrast(getComputedStyle(edge).color, behind),
          contrast(getComputedStyle(s.closest('figure').querySelector('figcaption')).color, paper)];
      }).flat();
    })()`);
    for (const ratio of ratios) assert.ok(ratio >= 4.5, theme + " " + width + " " + ratios);
    assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), "no page scroll at " + width);
  }
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});

test("Process timeline renders weeks of cited claims offline", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-process-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(__dirname, "offline.py"), root]);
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
