"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const REPO = path.resolve(__dirname, "../..");
const SITE = path.join(REPO, "site");
const PREFIX = "/liftbridge-controller/";
const BOOKMARKS = JSON.parse(fs.readFileSync(path.join(__dirname, "bookmarks.json"), "utf8"));
const WAIT_MS = 30000;
const POLL_MS = 50;
// Navigation drops the page's context under an evaluation; any other CDP error is a failure.
const CONTEXT_LOST = /Cannot find context|context was destroyed|navigated or closed/;
// A request paused just before Fetch.disable is released by the disable itself.
const FETCH_OFF = /Fetch domain is not enabled/;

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
    this.listeners = [];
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
          const allowed = new URL(request.url).origin === this.allowedOrigin;
          if (!allowed) this.blocked.push(request.url);
          this.send(allowed ? "Fetch.continueRequest" : "Fetch.failRequest",
            allowed ? { requestId } : { requestId, errorReason: "BlockedByClient" }, this.session)
            .catch((e) => { if (!FETCH_OFF.test(e.message)) this.errors.push(e.message); });
        } else if (msg.method === "Runtime.exceptionThrown") {
          this.errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
        }
        if (msg.method) for (const listen of this.listeners) listen(msg.method, msg.params);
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

  // listen(method, params) receives every CDP event of the browser; the returned function stops it.
  on(listen) {
    this.listeners.push(listen);
    return () => { this.listeners = this.listeners.filter((l) => l !== listen); };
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
    const PLAYBACK_BUDGET_MS = require("../../site/source-core.js").playDelay(Infinity, 1).wait + 1;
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
    const name = !rel || rel.endsWith("/") ? (rel || "") + "index.html" : rel;
    const file = [path.join(root, name), path.join(root, "showcase", name)].find((f) => fs.existsSync(f)) || path.join(root, name);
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

async function chooseTheme(browser, value) {
  await browser.evalOrNull(`document.querySelector('#theme').value = '${value}';
    document.querySelector('#theme').dispatchEvent(new Event('change'))`);
}

const sendKey = async (browser, key, windowsVirtualKeyCode) => {
  for (const type of ["keyDown", "keyUp"]) {
    await browser.send("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode }, browser.session);
  }
};

module.exports = { REPO, SITE, PREFIX, BOOKMARKS, WAIT_MS, Browser, READY, open, shown, checkBookmarks, END, pick, replaysToEnd, assertAtEnd, staticSite, CHROME, skip, chooseTheme, sendKey };
