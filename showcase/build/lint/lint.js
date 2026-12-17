"use strict";

// Site polish, Q4, Q8, Q11a, Q12
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, WAIT_MS, staticSite } = require("../harness.js");

const RULES = path.join(__dirname, "rules");
const THEMES = ["light", "dark"];
const QUIET_MS = 500;
const POLL_MS = 50;

const size = (width, height, deviceScaleFactor = 1) => ({ width, height, deviceScaleFactor, mobile: width < 600 });
const PULL_REQUEST = [size(390, 844), size(1366, 768), size(1920, 1080)];
// Grader experience, Q47b
const FULL = [size(360, 740), size(390, 844), size(1366, 650), size(1366, 768), size(1440, 900),
  size(1920, 1080), size(2560, 1600), size(1728, 1117, 2)];

const viewports = () => (process.env.LINT_VIEWPORTS === "full" ? FULL : PULL_REQUEST);

// Each rule is a file of rules/ exporting check({ browser, page, events }) => Promise<string[]> | string[]:
// one problem per string, events being every CDP event since the page's navigation.
function rules(only) {
  return fs.readdirSync(RULES).filter((f) => f.endsWith(".js")).sort()
    .map((f) => ({ name: path.basename(f, ".js"), ...require(path.join(RULES, f)) }))
    .filter((r) => !only || only.includes(r.name));
}

function pagesOf(root, dir = "") {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = dir ? dir + "/" + e.name : e.name;
    if (e.isDirectory()) return pagesOf(root, rel);
    return e.name.endsWith(".html") ? [rel] : [];
  }).sort();
}

let built;
function offlineBuild() {
  if (!built) {
    built = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-lint-"));
    process.on("exit", () => fs.rmSync(built, { recursive: true, force: true }));
    execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), built]);
  }
  return built;
}

async function settle(browser, inflight, last) {
  await browser.until("document.readyState === 'complete'", "the page to load");
  const end = Date.now() + WAIT_MS;
  while ((inflight.size || Date.now() - last() < QUIET_MS) && Date.now() < end) {
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

async function load(browser, url) {
  await browser.go("about:blank");
  const events = [];
  const inflight = new Set();
  let last = Date.now();
  const stop = browser.on((method, params) => {
    events.push({ method, params });
    if (method === "Network.requestWillBeSent") inflight.add(params.requestId);
    if (method === "Network.loadingFinished" || method === "Network.loadingFailed") inflight.delete(params.requestId);
    last = Date.now();
  });
  try {
    await browser.send("Page.navigate", { url }, browser.session);
    await settle(browser, inflight, () => last);
  } finally {
    stop();
  }
  return events;
}

// Serves root, loads every page under it at each viewport in both themes, and once the page has
// settled awaits onView({ browser, page, url, viewport, theme, events }), events being every CDP
// event since the page's navigation. t.after receives the cleanup of the server and the browser.
async function eachView(t, root, sizes, onView) {
  const { browser, base } = await staticSite(t, root);
  await browser.send("Network.enable", {}, browser.session);
  await browser.send("Log.enable", {}, browser.session);
  for (const page of pagesOf(root)) {
    for (const viewport of sizes) {
      await browser.send("Emulation.setDeviceMetricsOverride", viewport, browser.session);
      for (const theme of THEMES) {
        await browser.send("Emulation.setEmulatedMedia",
          { features: [{ name: "prefers-color-scheme", value: theme }] }, browser.session);
        const url = base + page;
        await onView({ browser, page, url, viewport, theme, events: await load(browser, url) });
      }
    }
  }
}

// The problems of every page under root, at each viewport in both themes, grouped by page and
// problem: ["page rule: problem (at 390×844 dark, …)"]. only limits the rules to those names.
async function lintSite(t, root, sizes = viewports(), only = null) {
  const chosen = rules(only);
  const grouped = new Map();
  await eachView(t, root, sizes, async ({ browser, page, url, viewport, theme, events }) => {
    for (const rule of chosen) {
      for (const problem of await rule.check({ browser, page: url, events })) {
        const key = page + " " + rule.name + ": " + problem;
        grouped.set(key, [...(grouped.get(key) || []), viewport.width + "×" + viewport.height + " " + theme]);
      }
    }
  });
  return [...grouped].map(([key, at]) => key + " (at " + at.join(", ") + ")");
}

module.exports = { PULL_REQUEST, FULL, viewports, rules, offlineBuild, eachView, lintSite };
