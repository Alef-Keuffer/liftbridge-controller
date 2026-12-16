// The current site's compatibility check (grader experience, Q2, Q17, Q50, Q51): real
// bookmarks, captured replay and the local live mode, played in headless Chrome. Chrome is
// driven over --remote-debugging-pipe with Node's own modules, so no npm package is used.
// It lives outside site/, so nothing of it is published (Q52a).
//
//   node --test pages/browser.test.js
//
// CHROME names the browser; otherwise the usual macOS and Linux places are tried. Without
// a browser the tests are skipped, except in CI, where they fail. The live test plays the
// built ada/bin/bridge_main (or BRIDGE) and is skipped when there is none (`alr build` in ada/).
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
const PREFIX = "/liftbridge-controller/";  // the site's address on Pages
const BOOKMARKS = JSON.parse(fs.readFileSync(path.join(__dirname, "bookmarks.json"), "utf8"));
const WAIT = 15000;  // ms a page may take to show what a bookmark expects
const POLL = 50;  // ms between two looks at the page while waiting
// Navigation drops the page's context under an evaluation; any other CDP error is a failure.
const CONTEXT_LOST = /Cannot find context|context was destroyed|navigated or closed/;

function findChrome() {
  const candidates = [process.env.CHROME,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return candidates.find((c) => c && fs.existsSync(c)) || null;
}

// ---- The browser: one headless Chrome, one tab, CDP messages over its pipe (fd 3 in, fd 4 out).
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
    this.errors = [];  // uncaught page errors since the last navigation
    // A browser that dies fails every message still waiting for its answer.
    proc.once("exit", (code) => {
      for (const { reject } of this.waiting.values()) reject(new Error("Chrome exited with " + code));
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
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
    });
  }

  // The value of `expr` in the page; null while the page is between documents, or when
  // `expr` throws there because what it reads is not drawn yet.
  async eval(expr) {
    let r;
    try {
      r = await this.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, this.session);
    } catch (e) {
      if (CONTEXT_LOST.test(e.message)) return null;
      throw e;
    }
    return r.exceptionDetails ? null : r.result.value;
  }

  // Waits at most `wait` ms until `expr` is truthy in the page, and returns its value.
  async until(expr, what, wait = WAIT) {
    const end = Date.now() + wait;
    for (;;) {
      const v = await this.eval(expr);
      if (v) return v;
      if (Date.now() > end) throw new Error("timed out waiting for " + (what || expr));
      await new Promise((r) => setTimeout(r, POLL));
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

// ---- The static site: `root` at PREFIX on 127.0.0.1, as Pages serves it, and nothing else.
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

// server.requests lists each request's method and path.
function serveStatic(root) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    server.requests.push(req.method + " " + url.pathname);
    let rel;
    try {
      rel = decodeURIComponent(url.pathname).slice(PREFIX.length);
    } catch (e) {
      if (!(e instanceof URIError)) throw e;
      rel = null;  // a bad %-escape names no file: 404
    }
    const file = path.join(root, rel || "index.html");
    if (rel === null || !url.pathname.startsWith(PREFIX) || !file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(200, { "Content-Type": (TYPES[path.extname(file)] || "text/plain") + "; charset=utf-8" });
    fs.createReadStream(file).pipe(res);
  });
  server.requests = [];
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

// ---- What a page shows: its selection and its evidence, read from the DOM only.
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

// Opens bookmark `url` (relative to the site) and returns what its page shows, the
// drawer's text waited for when the bookmark opens one.
async function open(browser, base, url) {
  await browser.go(base + url);
  return shown(browser, url);
}

async function shown(browser, url) {
  const page = pageOf(url);
  await browser.until(READY[page], page + " of " + url);
  // The player draws the log at rest before it goes to the bookmark's step, its last act.
  const step = /[#&]step=(\d+)/.exec(url);
  if (page === "player" && step) await browser.until("/^(Step )?" + step[1] + " \\//.test(" + STEPCOUNT + ")", "step " + step[1] + " of " + url);
  if (url.includes("src="))await browser.until(DRAWER, "the drawer of " + url);
  await browser.until("!document.querySelector('.src-body .src-error')", "no loading source of " + url);
  return browser.eval(SHOWN[page]);
}

// A URL as its path and query, and its hash's fields in order of name.
function addressOf(url) {
  const [rest, hash = ""] = url.split("#");
  return [rest, hash.split("&").filter(Boolean).sort()];
}

// Every bookmark of bookmarks.json, opened at `base`: the failures, none when the site
// still shows what each one recorded, its location kept (no redirect, no lost hash).
async function checkBookmarks(browser, base) {
  const failures = [];
  for (const b of BOOKMARKS.bookmarks) {
    try {
      const got = await open(browser, base, b.url);
      if (process.env.RECORD) b.shows = got;
      assert.deepEqual(got, b.shows, "shows " + JSON.stringify(got));
      // The page may reorder its hash fields as it rewrites them, never drop or change one.
      const href = await browser.eval("location.href");
      assert.deepEqual(addressOf(href), addressOf(base + b.url), "the address became " + href);
      assert.deepEqual(browser.errors, [], b.url + " threw");
    } catch (e) {
      failures.push(b.url + ": " + e.message.split("\n")[0]);
    }
  }
  return failures;
}

// ---- Actions on a page, and what it shows, as expressions evaluated in it.
const END = "document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })), true";
const CURRENT = "document.querySelector('#log .current').textContent";
const STEPCOUNT = "document.getElementById('stepcount').textContent";
// Picker `id` set to the option `which` finds, as a reader picks it.
const pick = (id, which) => "(() => { const p = document.getElementById('" + id + "');" +
  " p.value = [...p.options].find(" + which + ").value; p.dispatchEvent(new Event('change')); return true; })()";
const regexpOf = (text) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

// The player, at its last step, shows the last line of the captured log `file` (runs/).
async function replaysToEnd(browser, file) {
  await browser.eval(END);
  const lines = fs.readFileSync(path.join(SITE, "runs", file), "utf8").trim().split("\n");
  assert.equal(await browser.eval(STEPCOUNT), lines.length + " / " + lines.length);
  assert.match(await browser.eval(CURRENT), regexpOf(lines.at(-1).split(" # ")[0]));
}

// Chrome on a static server of `root`, each closed after the test `t`.
async function staticSite(t, root) {
  const server = await serveStatic(root);
  t.after(() => server.close());
  const browser = await Browser.launch(CHROME);
  t.after(() => browser.close());
  return { server, browser, base: "http://127.0.0.1:" + server.address().port + PREFIX };
}

// ---- The tests.
const CHROME = findChrome();
const skip = CHROME ? false : (process.env.CI ? false : "no Chrome: set CHROME to run the site check");

test("the current site", { skip }, async (t) => {
  const { server, browser, base } = await staticSite(t, SITE);

  await t.test("every recorded bookmark shows its selection and evidence", async () => {
    const failures = await checkBookmarks(browser, base);
    if (process.env.RECORD) fs.writeFileSync(path.join(__dirname, "bookmarks.json"), JSON.stringify(BOOKMARKS, null, 1) + "\n");
    assert.deepEqual(failures, []);
  });

  // Leaving a bookmark by a picker or a link, then Back, shows the bookmark again.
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
      const there = await browser.eval("location.href");
      await browser.eval(leave[how]);
      await browser.until("location.href !== " + JSON.stringify(there) + " && document.readyState === 'complete'", "leaving " + url);
      await browser.eval("history.back(), true");
      await browser.until("location.href === " + JSON.stringify(there), "Back to " + there);
      assert.deepEqual(await shown(browser, url), recorded);
      assert.deepEqual(browser.errors, []);
    });
  }

  // A captured run replays from its JSON alone: the static server is asked for files only (ADR-0015).
  await t.test("S1's capture replays to its last line", async () => {
    server.requests = [];
    await open(browser, base, "player.html?run=s1_main");
    await replaysToEnd(browser, "s1_main.actual.txt");
    assert.deepEqual(server.requests.filter((r) => !r.startsWith("GET ")), []);
  });

  await t.test("S3's run 8, picked, replays alternative 3 and names its run in the address", async () => {
    server.requests = [];
    await open(browser, base, "player.html?run=s3_give_up_race");
    await browser.eval(pick("runPick", "(o) => o.textContent === 'run8'"));
    assert.match(await browser.until("location.search.includes('log=run8') && location.search"), /run=s3_give_up_race&log=run8/);
    assert.deepEqual((await shown(browser, "player.html")).verdicts, ["pass: tracecheck ✓ 3 of 4", "pass: safetycheck ✓"]);
    await replaysToEnd(browser, "s3_give_up_race.run8.actual.txt");
    assert.deepEqual(server.requests.filter((r) => !r.startsWith("GET ")), []);
  });

  // Only site/serve.py makes the live run: on the static site run=live has nothing to play.
  await t.test("the static site has no live run", async () => {
    await browser.go(base + "player.html?run=live");
    assert.equal(await browser.until("document.getElementById('title').textContent === 'Could not load the run' && 'shown'"), "shown");
  });
});

// The check fails on a broken site: a copy of site/ without compare.html, and whose player
// ignores log=, the run a bookmark names.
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

// ---- The local live mode (site/serve.py): the form on 127.0.0.1 runs the Ada build on an
// ad-hoc scenario, and the player shows its safetycheck verdict only, with no expected
// log to match and so no ids (SPEC.md D8, D10; ADR-0015).
const BRIDGE = process.env.BRIDGE || path.join(REPO, "ada", "bin", "bridge_main");
const ADHOC = "boat 1 at 0\ncar 1 at 2000\n";  // in no file of scenarios/
const LIVE_WAIT = 120000;  // ms: bridge_main plays the scenario's minute at speed 10
const LIVE_SETUP = 30000;  // ms for Chrome and serve.py to start, beyond LIVE_WAIT

// serve.py on a free port of 127.0.0.1, its port read from its first line.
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
test("the live form plays an ad-hoc scenario with its safetycheck verdict only", { skip: liveSkip, timeout: LIVE_WAIT + LIVE_SETUP }, async (t) => {
  const live = await serveLive();
  t.after(() => live.proc.kill());
  const browser = await Browser.launch(CHROME);
  t.after(() => browser.close());
  assert.equal(execFileSync("python3", ["-c", "import serve; print(serve.HOST)"], { cwd: SITE }).toString().trim(), "127.0.0.1");

  const base = "http://127.0.0.1:" + live.port + "/";
  await browser.go(base + "live");
  await browser.until("document.getElementById('scenario')", "the live form");
  await browser.eval("document.getElementById('scenario').value = " + JSON.stringify(ADHOC) + "; document.querySelector('form button').click(), true");
  await browser.until("location.href === " + JSON.stringify(base + "player.html?run=live") + " && " + READY.player, "the live run", LIVE_WAIT);

  const got = await shown(browser, "player.html?run=live");
  assert.equal(got.scenario, "live");
  assert.deepEqual(got.verdicts, ["pass: safetycheck ✓"]);
  assert.equal(await browser.eval("document.getElementById('files').hidden && document.getElementById('compareLink').hidden"), true);
  // No line matched an expected line, so none carries an id or an expected line.
  assert.equal(await browser.eval("/expected line/.test(document.getElementById('log').textContent)"), false);
  const steps = await browser.eval("document.querySelectorAll('#log [data-i]').length");
  for (let i = 1; i < steps; i++) {
    await browser.eval("document.getElementById('next').click(), true");
    assert.equal(await browser.eval("document.querySelectorAll('#idChips > *').length"), 0, "ids at step " + i);
  }
  assert.deepEqual(browser.errors, []);
});

// The prototype sits beside site/, outside the Pages build.
async function openOverview(browser, base) {
  await browser.go(base + "overview/index.html");
  await browser.until("!!document.querySelector('#revision')", "Overview capture");
}

// Grader experience Q9, Q13. Include repeated runs and separate process evidence.
test("Overview distinguishes scenarios, repeated runs and revisions", { skip }, async (t) => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
  }, browser.session);
  await openOverview(browser, base);
  // Grader experience Q13. Report passing scenarios separately from runs.
  const results = await browser.eval("Array.from(document.querySelectorAll('.intro tr'), row => row.innerText)");
  assert.match(results[0] || "", /tracecheck.*safetycheck/);
  assert.deepEqual(results.slice(1).map(row => row.split(/\s+/)), [
    ["Ada/SPARK", "19/19", "19/19"], ["Java", "19/19", "19/19"], ["Rust", "19/19", "19/19"],
  ]);
  const facts = await browser.eval("document.querySelector('#facts')?.innerText");
  assert.match(facts, /3\s+implementations/i);
  assert.match(facts, /19\s+distinct scenarios/i);
  assert.match(facts, /84\s+captured runs/i);
  for (const language of ["Ada/SPARK", "Java", "Rust"]) assert.ok(facts.includes(language + " 28"));
  assert.match(facts, /2026-12-11.*66a6c80/);
  const links = await browser.eval("Array.from(document.querySelectorAll('main a'), a => a.href)");
  assert.ok(links.some(link => link.includes("/blob/66a6c80") && link.endsWith("/SPEC.md")));
  assert.ok(links.some(link => link.includes("/blob/f0df2e7") && link.endsWith("/RETROSPECTIVE.md")));
  assert.ok(links.includes(base + "site/player.html?run=s1_main"));
  await browser.until("document.querySelector('input[type=range]').valueAsNumber > 0", "S1 autoplay");
});

// Verifies: J1, J2, S1. Step through the captured commands and confirmations.
test("Overview holds S1 still under reduced motion and steps through both journeys", { skip }, async (t) => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  }, browser.session);
  await openOverview(browser, base);
  assert.equal(await browser.eval("document.querySelector('#play').textContent"), "Play");
  assert.match(await browser.eval("document.querySelector('#event').textContent"), /In\(Span, Raised\)/);
  await browser.eval("document.querySelector('input[type=range]').focus()");
  for (const type of ["keyDown", "keyUp"]) {
    await browser.send("Input.dispatchKeyEvent", { type, key: "ArrowLeft", windowsVirtualKeyCode: 37 }, browser.session);
  }
  assert.match(await browser.eval("document.querySelector('#event').textContent"), /Out\(Span, StartTimer/);
  const step = async n => browser.eval(`(() => {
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

// Grader experience Q47b, Q48.
test("Overview fits phones and projectors and remembers a theme override", { skip }, async (t) => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "dark" }],
  }, browser.session);
  await openOverview(browser, base);
  const theme = "getComputedStyle(document.documentElement).colorScheme";
  assert.equal(await browser.eval(theme), "dark");
  await chooseTheme(browser, "light");
  await openOverview(browser, base);
  assert.equal(await browser.eval(theme), "light");
  for (const [width, height, deviceScaleFactor = 1] of [
    [360,740], [390,844], [1366,650], [1366,768], [1440,900],
    [1920,1080], [2560,1600], [1728,1117,2],
  ]) {
    await browser.send("Emulation.setDeviceMetricsOverride",
      { width, height, deviceScaleFactor, mobile: false }, browser.session);
    assert.ok(await browser.eval("document.documentElement.scrollWidth <= innerWidth"), "overflow at " + width);
    if (width >= 1366) {
      assert.ok(await browser.eval("document.querySelector('#event').getBoundingClientRect().bottom <= innerHeight"),
        "event below fold at " + height);
    }
  }
});

// Verifies: S5, D8, T5, T6. Follow all events, including equal timestamps.
test("Simulation holds Step steady while the S5 log and diagram follow", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.go(base + "simulation/index.html");
  await browser.until("document.querySelector('#step')?.disabled === false", "S5 ready");
  for (const [width, height] of [[360,740], [390,844], [1366,650], [1366,768], [1440,900]]) {
    await browser.send("Emulation.setDeviceMetricsOverride",
      { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);
    for (const theme of ["light", "dark"]) {
      await chooseTheme(browser, theme);
      assert.equal(await browser.eval("getComputedStyle(document.documentElement).colorScheme"), theme);
      const positions = await browser.eval(`(() => {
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

// Verifies: S5, D8, T5. Keyboard inspection keeps the S5 selection paused.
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
  assert.equal(await browser.eval("document.querySelector('#event').textContent"), "At rest");
  await browser.eval("document.querySelector('#log button:nth-child(7)').click(); document.querySelector('#step').focus()");
  await key("Enter", 13);
  const event = "document.querySelector('#event').textContent";
  assert.equal(await browser.eval(event), "In(Road, BarriersDown)");
  await browser.eval("document.querySelector('#play').click(); document.querySelector('#inspect')?.focus()");
  assert.equal(await browser.eval("document.activeElement.id"), "inspect");
  await key("Enter", 13);
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "source inspector open");
  assert.equal(await browser.eval("document.querySelector('#play').textContent"), "Play");
  assert.equal(await browser.eval("document.getAnimations().length"), 0);
  assert.match(await browser.eval("document.querySelector('.src-where').textContent"), /^scenarios\/s5_car_stays\.expected\.txt:(17|18)$/);
  assert.ok(await browser.eval("document.querySelector('.src-drawer .src-text').textContent.includes(" + event + ")"));
  assert.ok(await browser.eval("(() => { const r = document.querySelector('.src-drawer').getBoundingClientRect(); return r.left === 0 && r.width === innerWidth && r.height === innerHeight; })()"), "focused small-screen view");
  assert.ok(await browser.eval("document.documentElement.scrollWidth <= innerWidth"));
  const inspected = await browser.eval(event);
  await key("Escape", 27);
  await browser.until("document.querySelector('.src-drawer')?.hidden === true", "return to replay");
  assert.equal(await browser.eval("document.activeElement.id"), "inspect");
  assert.equal(await browser.eval(event), inspected);
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(await browser.eval("document.getElementById('play').textContent"), "Play", "deliberate resume");
  assert.equal(await browser.eval(event), inspected, "step stays paused after closing");
  await browser.eval("document.querySelector('#log button:nth-child(8)').click()");
  for (const [width, height] of [[360,740], [740,360]]) {
    await browser.send("Emulation.setDeviceMetricsOverride",
      { width, height, deviceScaleFactor: 1, mobile: false }, browser.session);
    await browser.eval("scrollTo(0, document.documentElement.scrollHeight)");
    assert.ok(await browser.eval(`["event", "step", "inspect", "log"].every(id => {
      const box = document.getElementById(id).getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight;
    }) && document.querySelector('#inspect').getBoundingClientRect().bottom <=
      document.querySelector('#log').getBoundingClientRect().top`), "controls and log at " + width);
  }
  assert.match(await browser.eval("document.querySelector('.current').innerText"), /T5/);
  assert.match(await browser.eval("document.querySelector('#log [aria-current]').innerText"), /T5/);
  assert.deepEqual(browser.errors, []);
});

// Verifies: S5, D8, T14. Play across the command, before the Raised report.
test("Simulation respects motion preference during a recorded raise", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.go(base + "simulation/index.html");
  await browser.until("document.querySelector('#step')?.disabled === false", "S5 ready");
  for (const value of ["reduce", "no-preference"]) {
    await browser.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value }],
    }, browser.session);
    await browser.eval("document.querySelector('#log button:nth-child(11)').click()");
    await browser.eval("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))");
    await browser.eval("document.querySelector('#play').click()");
    await browser.until("document.querySelector('#indications').textContent.includes('Span rising')", "raise");
    assert.equal(await browser.eval("document.querySelector('#span').getAnimations().length > 0"),
      value === "no-preference");
    await browser.eval("document.querySelector('#reset').click()");
  }
});

// What Simulation says of the bridge at state s, from Bridge.snapshots: the commands and
// sensor reports alone (D8), never the time since a command.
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

// Verifies: J1, J2, E3, D8, S3. Grader experience Q19, Q20, Q50. Every captured run of each
// language, picked by its address in the offline report, against Bridge.snapshots.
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
  const SIZES = [[1366, 768], [360, 740], [1440, 900]];  // projector, phone, desktop (Q47)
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
          const got = await browser.eval(SIMULATED);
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
            // E3: the raise is never confirmed, so the span stays rising beside the alarm.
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

// Verifies: S3, S5, D8. Grader experience Q2, Q17, Q47, Q50. Bookmarked choices survive
// picking, stepping, seeking and playing, and the full player opens the same event.
test("Simulation keeps bookmarked choices as the reader picks, steps, seeks and plays", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  const get = (expr) => browser.eval(expr);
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
  await get("document.getElementById('play').click(), true");
  await browser.until("document.getElementById('count').textContent === '36 / 37'", "play at 16×");
  await get("document.getElementById('play').click(), true");
  assert.equal(await get("document.getElementById('play').textContent"), "Play");
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(await get("document.getElementById('count').textContent"), "36 / 37", "Pause holds the event");
  assert.deepEqual(browser.errors, []);
});

// Grader experience Q50. An unknown run in the address selects nothing and says so.
test("Simulation names a run that was not captured", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await browser.go(base + "simulation/index.html?run=live");
  await browser.until("/No run named/.test(document.getElementById('event').textContent)", "no live run");
  assert.equal(await browser.eval("document.getElementById('play').disabled"), true);
  assert.deepEqual(browser.errors, []);
});

// Verifies: S3, S5, T5, T19, D8. Grader experience Q17, Q23, Q45, Q47a, Q50.
// Deep links, tabs, switching Markdown/diagrams/code, side-by-side vs narrow view,
// revision & permalink, pause, deliberate resume and Browser Back, all offline.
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

  // 1. S3 Ada run 8 deep link at desktop width (side-by-side): two tabs, second active.
  await browser.send("Emulation.setDeviceMetricsOverride",
    { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "simulation/index.html?run=s3_give_up_race&log=run8#step=20&src=SPEC.md:400:r;ada/src/system/river_controller.adb:68:c&tab=1");
  await ready("S3 Ada run 8 deep link");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text .hljs-keyword')", "highlighted Ada code");
  assert.equal(await browser.eval("document.getElementById('scenarioPick').value"), "s3_give_up_race");
  assert.equal(await browser.eval("document.getElementById('implPick').value"), "ada");
  assert.equal(await browser.eval("document.getElementById('runPick').selectedOptions[0].textContent"), "run8");
  assert.equal(await browser.eval("document.getElementById('count').textContent"), "20 / 35");
  assert.equal(await browser.eval("document.getElementById('event').textContent"), "In(River, ChannelOccupied)");
  assert.equal(await browser.eval("document.getElementById('play').textContent"), "Play");
  assert.equal(await browser.eval("document.querySelector('.src-where').textContent"), "ada/src/system/river_controller.adb:68");
  assert.equal(await browser.eval("document.querySelector('.src-rev').textContent"), "Capture 2026-12-11 · 66a6c80");
  assert.match(await browser.eval("document.querySelector('.src-github').href"),
    /\/blob\/66a6c80c9ef1fcd2043d3103434eb1a8ab281a86\/ada\/src\/system\/river_controller\.adb#L68$/);
  assert.match(await browser.eval("getComputedStyle(document.querySelector('.src-github'), '::after').content"), /internet/i);
  assert.doesNotMatch(await browser.eval("getComputedStyle(document.querySelector('#expected a'), '::after').content"), /internet/i);
  // Side-by-side: current line stays readable beside the drawer, with no horizontal overflow.
  assert.ok(await browser.eval(`(() => {
    const ev = document.getElementById('event').getBoundingClientRect();
    const dr = document.querySelector('.src-drawer').getBoundingClientRect();
    const line = document.querySelector('.src-line').getBoundingClientRect();
    const body = document.querySelector('.src-body').getBoundingClientRect();
    return dr.left > 0 && ev.right <= dr.left && ev.width > 150 &&
      line.top >= body.top && line.bottom <= body.bottom &&
      document.documentElement.scrollWidth <= innerWidth;
  })()`), "side-by-side layout and readable current line");
  // Switch to SPEC.md tab (rendered Markdown + Mermaid diagram) and toggle Code/Rendered.
  await browser.eval("document.querySelectorAll('.src-pick')[0].click(), true");
  await browser.until("document.querySelector('.src-md .src-on') && document.querySelector('.src-md pre.mermaid svg')?.getBoundingClientRect().width > 0",
    "SPEC.md rendered with Mermaid diagram");
  assert.equal(await browser.eval("document.querySelector('.src-where').textContent"), "SPEC.md:400");
  await browser.eval("[...document.querySelectorAll('.src-view')].find(b => b.textContent === 'Code').click(), true");
  await browser.until("document.querySelector('.src-code .src-line')", "SPEC.md code view");
  // Open a third source (the matched expected log line), then close the inspector via Close button.
  await browser.eval("document.querySelector('#expected a').click(), true");
  await browser.until("document.querySelector('.src-where').textContent === 'scenarios/s3_give_up_race.expected.txt:107'", "expected log tab");
  assert.equal(await browser.eval("document.querySelectorAll('.src-tab').length"), 3);
  await browser.eval("document.querySelector('.src-close').click(), true");
  await browser.until("document.querySelector('.src-drawer').hidden === true", "closed via Close button");
  assert.equal(await browser.eval("location.hash"), "#step=20");
  assert.equal(await browser.eval("document.getElementById('runPick').selectedOptions[0].textContent"), "run8");
  assert.equal(await browser.eval("document.getElementById('count').textContent"), "20 / 35");

  // 2. S5: start playback, inspect via id chip & popover, switch sources, return via Browser Back.
  await browser.go(base + "simulation/index.html?run=s5_car_stays#step=8");
  await ready("S5 at step 8");
  assert.equal(await browser.eval(`(() => {
    document.getElementById('play').click();
    const playing = document.getElementById('play').textContent;
    const chip = document.querySelector('#ids .idchip-link');
    chip.focus();
    chip.click();
    return playing;
  })()`), "Pause");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-md .src-on')", "T5 in SPEC.md");
  assert.equal(await browser.eval("document.getElementById('play').textContent"), "Play", "opening source pauses playback");
  assert.equal(await browser.eval("document.querySelector('.src-where').textContent"), "SPEC.md:350");
  // Switch to Ada code via the T5 popover.
  await browser.eval("document.querySelector('#ids .idchip-more').click(), true");
  await browser.eval("[...document.querySelectorAll('.idpop a')].find(a => a.textContent === 'ada/src/system/road_controller.adb:92').click(), true");
  await browser.until("document.querySelector('.src-where').textContent === 'ada/src/system/road_controller.adb:92'", "Ada T5 tab");
  assert.equal(await browser.eval("document.querySelectorAll('.src-tab').length"), 2);
  // Also open Ada/Java/Rust side-by-side tab from the popover.
  await browser.eval("document.querySelector('#ids .idchip-more').click(), true");
  await browser.eval("document.querySelector('.idpop .idpop-side').click(), true");
  await browser.until("document.querySelectorAll('.src-pane').length === 3", "3-language side-by-side tab");
  // Navigate Back: closes inspector, preserves S5 step 8, restores focus to T5 chip link, stays paused.
  await browser.eval("history.back(), true");
  await browser.until("document.querySelector('.src-drawer').hidden === true", "closed by Browser Back");
  assert.equal(await browser.eval("location.hash"), "#step=8");
  assert.equal(await browser.eval("document.getElementById('scenarioPick').value"), "s5_car_stays");
  assert.equal(await browser.eval("document.getElementById('count').textContent"), "8 / 37");
  assert.equal(await browser.eval("document.activeElement.classList.contains('idchip-link') && document.activeElement.textContent"), "T5");
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(await browser.eval("document.getElementById('play').textContent"), "Play", "stays paused after Back");
  assert.equal(await browser.eval("document.getElementById('count').textContent"), "8 / 37");

  // 3. Narrow screen (360×740): focused small-screen view, Escape exit, and closing the last tab ×.
  await browser.send("Emulation.setDeviceMetricsOverride",
    { width: 360, height: 740, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.eval("document.getElementById('inspect').focus(); document.getElementById('inspect').click(), true");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-text')", "narrow inspect open");
  assert.ok(await browser.eval(`(() => {
    const dr = document.querySelector('.src-drawer').getBoundingClientRect();
    return dr.left === 0 && dr.width === innerWidth && dr.height === innerHeight &&
      document.documentElement.scrollWidth <= innerWidth;
  })()`), "focused view on narrow screen");
  await key("Escape", 27);
  await browser.until("document.querySelector('.src-drawer').hidden === true", "closed by Escape");
  assert.equal(await browser.eval("document.activeElement.id"), "inspect");
  assert.equal(await browser.eval("document.getElementById('count').textContent"), "8 / 37");
  // Reopen and close via the tab's × button.
  await browser.eval("document.getElementById('inspect').click(), true");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-x')", "reopen to close via tab ×");
  await browser.eval("document.querySelector('.src-x').click(), true");
  await browser.until("document.querySelector('.src-drawer').hidden === true", "closed via tab ×");
  assert.equal(await browser.eval("document.activeElement.id"), "inspect");

  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});

const REPORT_SECTIONS = ["Overview", "Specification", "Simulation", "Verification", "Process", "Demonstration"];

// Grader experience Q8, Q16. Exercise the links served from the repository root.
test("Overview and Simulation share report destinations, tools and original documents", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  for (const page of ["overview", "simulation"]) {
    await browser.go(base + page + "/index.html");
    await browser.until("!!document.querySelector('header nav')", "report navigation");
    const links = await browser.eval("Array.from(document.querySelectorAll('header nav a'), a => [a.textContent, a.href])");
    assert.deepEqual(links.map(([name]) => name), REPORT_SECTIONS);
    for (const [name, href] of links) {
      await browser.go(href);
      const target = name === "Simulation" ? "#step:enabled" : "#" + name.toLowerCase();
      await browser.until(`!!document.querySelector('${target}') && document.querySelector('header [aria-current]')?.textContent === '${name}'`, href);
    }
    await browser.go(base + page + "/index.html");
    await browser.until("!!document.querySelector('header nav')", "report navigation");
    const footer = await browser.eval("Array.from(document.querySelectorAll('footer a'), a => a.href)");
    for (const file of ["player.html", "compare.html", "trace.html", "model.html", "runs/src/SPEC.md", "runs/src/TEST.md"]) {
      assert.ok(footer.includes(base + "site/" + file), file);
      assert.equal((await fetch(base + "site/" + file)).status, 200);
    }
    assert.ok(footer.includes("https://alef-keuffer.github.io/liftbridge-controller/classic/"));
  }
});

async function chooseTheme(browser, value) {
  await browser.eval(`document.querySelector('#theme').value = '${value}';
    document.querySelector('#theme').dispatchEvent(new Event('change'))`);
}

// Verifies: S1, S5. Grader experience Q47–48.
test("Overview and Simulation follow the system and share a keyboard-accessible theme choice", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  const scheme = "getComputedStyle(document.documentElement).colorScheme";
  const prefer = value => browser.send("Emulation.setEmulatedMedia", { features: [
    { name: "prefers-color-scheme", value }, { name: "prefers-reduced-motion", value: "reduce" },
  ] }, browser.session);
  await prefer("light");
  await openOverview(browser, base);
  assert.equal(await browser.eval(scheme), "light");
  await prefer("dark");
  await browser.until(scheme + " === 'dark'", "system theme change");
  await chooseTheme(browser, "light");
  assert.equal(await browser.eval(scheme), "light");
  for (const [page, width] of [["simulation", 1366], ["overview", 360]]) {
    await browser.send("Emulation.setDeviceMetricsOverride",
      { width, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
    await browser.go(base + page + "/index.html");
    await browser.until("!!document.querySelector('#play:enabled')", page);
    assert.equal(await browser.eval(scheme), "light");
    const controls = page === "simulation"
      ? ["Scenario", "Implementation", "Reset", "Play", "Step", "Seek"]
      : ["Scenarios passed per check ↓", "Replay S1 →", "Process ↓", "Play", "S1 event"];
    for (const label of ["Lift bridge", ...REPORT_SECTIONS, "Theme", ...controls]) {
      for (const type of ["keyDown", "keyUp"]) {
        await browser.send("Input.dispatchKeyEvent", { type, key: "Tab", windowsVirtualKeyCode: 9 }, browser.session);
      }
      assert.equal(await browser.eval(`(() => {
        const el = document.activeElement;
        const rect = el.getBoundingClientRect();
        if (getComputedStyle(el).outlineStyle === 'none' || rect.top < 0 || rect.bottom > innerHeight) return null;
        if (el.id === 'revision') return el.href.split('/').pop();
        return el.getAttribute('aria-label') || el.textContent;
      })()`), label);
    }
    await chooseTheme(browser, "system");
    assert.equal(await browser.eval(scheme), "dark");
    await chooseTheme(browser, "light");
  }
});

// Verifies: S1, S5, T5. Measure rendered colours, including the selected transition.
test("Overview and Simulation keep text and diagram cues distinct in both themes", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  for (const page of ["overview", "simulation"]) {
    await browser.go(base + page + "/index.html");
    await browser.until("!!document.querySelector('#play:enabled')", page);
    if (page === "simulation") await browser.eval("document.querySelector('#log button:nth-child(8)').click()");
    for (const theme of ["light", "dark"]) {
      await chooseTheme(browser, theme);
      const ratios = await browser.eval(`(() => {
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
  assert.equal(await browser.eval(scheme), "dark");
  await chooseTheme(browser, "light");
  assert.equal(await browser.eval(scheme), "light");
});

// Verifies: S1, D8. A new Chrome profile sees only the generated directory.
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
  assert.match(await browser.eval("getComputedStyle(document.querySelector('#revision'), '::after').content"), /internet/i);
  await browser.until("document.fonts.ready.then(() => [...document.fonts].some(f => f.status === 'loaded'))");
  assert.deepEqual(browser.errors, []);
  // Grader experience Q45: open each claim's excerpt here; GitHub needs the network.
  await browser.eval("document.querySelector('nav a[href$=\"#process\"]').click(), true");
  await browser.until("location.hash === '#process'", "Process destination");
  const evidence = "[...document.querySelectorAll('details.evidence')].find(d => /arrival order/.test(d.textContent))";
  assert.equal(await browser.eval(evidence + ".checkVisibility()"), true);
  assert.equal(await browser.eval(evidence + ".querySelector('blockquote').checkVisibility()"), false);
  await browser.eval(evidence + ".querySelector('summary').click(), true");
  assert.match(await browser.eval(evidence + ".querySelector('blockquote').innerText"), /^RETROSPECTIVE\.md:41\n.*waiting-car arrival order/);
  assert.equal(await browser.eval(evidence + ".querySelector('blockquote').checkVisibility()"), true);
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8" }).trim();
  assert.match(await browser.eval(evidence + ".querySelector('a').href"), new RegExp("/blob/" + head + "/RETROSPECTIVE\\.md\\?plain=1#L41$"));
  assert.match(await browser.eval("getComputedStyle(" + evidence + ".querySelector('a'), '::after').content"), /internet/i);
  assert.match(await browser.eval(evidence + ".querySelector('small').innerText"), new RegExp("^Process \\d{4}-\\d\\d-\\d\\d / " + head.slice(0, 7) + "$"));
  const p1 = "[...document.querySelectorAll('details.evidence')].find(d => /P1/.test(d.textContent))";
  assert.equal(await browser.eval(p1 + ".querySelector('small').innerText"), "Capture 2026-12-11 / 66a6c80");
  assert.deepEqual(browser.blocked, []);
  const player = base + "site/";
  await open(browser, player, "player.html?run=s1_main#step=5&src=SPEC.md:61:r;ada/src/system/road_controller.adb:92:c&tab=1");
  assert.deepEqual(browser.blocked, []);
  await browser.until("document.querySelector('.src-text .hljs-keyword')?.innerText", "highlighted Ada");
  assert.doesNotMatch(await browser.eval("getComputedStyle(document.querySelector('#files a'), '::after').content"), /internet/i);
  assert.match(await browser.eval("getComputedStyle(document.querySelector('.src-github'), '::after').content"), /internet/i);
  await browser.eval("document.querySelector('.src-pick').click()");
  await browser.until("document.querySelector('.src-md pre.mermaid svg')?.getBoundingClientRect().width > 0", "SPEC diagram");
  await replaysToEnd(browser, "s1_main.actual.txt");
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
  for (const section of ["overview", "site"]) {
    assert.ok(server.requests.includes("GET " + PREFIX + section + "/version.json"));
  }
});
