"use strict";

// Site polish, Q4, Q8, Q11a, Q12
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, WAIT_MS, Browser, CHROME, staticSite } = require("../harness.js");

const RULES = path.join(__dirname, "rules");
const THEMES = ["light", "dark"];
const QUIET_MS = 500;
const POLL_MS = 50;
// Pages loaded at once by the whole-site lint, each in a browser of its own.
const TABS = 4;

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
  await browser.send("Page.navigate", { url: "about:blank" }, browser.session);
  await browser.until("location.href === 'about:blank'", "a blank page");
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

// Serves root, loads every page under it at each viewport in both themes, in up to tabs browsers at
// once, and once the page has settled awaits onView({ browser, page, url, viewport, theme, events }),
// events being every CDP event since the page's navigation. Returns the results of onView in the
// order of page, viewport and theme. t.after receives the cleanup of the server and the browsers.
async function eachView(t, root, sizes, onView, tabs = 1) {
  const views = pagesOf(root).flatMap((page) => sizes.flatMap((viewport) => THEMES.map((theme) => ({ page, viewport, theme }))));
  const first = await staticSite(t, root);
  const browsers = [first.browser];
  for (let i = 1; i < Math.min(tabs, views.length); i++) {
    const browser = await Browser.launch(CHROME);
    t.after(() => browser.close());
    browsers.push(browser);
  }
  const results = [];
  let next = 0;
  await Promise.all(browsers.map(async (browser) => {
    await browser.send("Network.enable", {}, browser.session);
    await browser.send("Log.enable", {}, browser.session);
    while (next < views.length) {
      const i = next++;
      const { page, viewport, theme } = views[i];
      await browser.send("Emulation.setDeviceMetricsOverride", viewport, browser.session);
      await browser.send("Emulation.setEmulatedMedia",
        { features: [{ name: "prefers-color-scheme", value: theme }] }, browser.session);
      const url = first.base + page;
      results[i] = await onView({ browser, page, url, viewport, theme, events: await load(browser, url) });
    }
  }));
  return results;
}

// The problems of every page under root, at each viewport in both themes, grouped by page and
// problem: ["page rule: problem (at 390×844 dark, …)"]. only limits the rules to those names.
async function lintSite(t, root, sizes = viewports(), only = null) {
  const chosen = rules(only);
  const missing = (only || []).filter((name) => !chosen.some((r) => r.name === name));
  if (missing.length) throw new Error("no lint rule named " + missing.join(", "));
  const views = await eachView(t, root, sizes, async ({ browser, page, url, viewport, theme, events }) => {
    const at = viewport.width + "×" + viewport.height + " " + theme;
    const found = [];
    for (const rule of chosen) {
      for (const problem of await rule.check({ browser, page: url, events })) found.push({ key: page + " " + rule.name + ": " + problem, at });
    }
    return found;
  }, TABS);
  const grouped = new Map();
  for (const { key, at } of views.flat()) grouped.set(key, [...(grouped.get(key) || []), at]);
  return [...grouped].map(([key, at]) => key + " (at " + at.join(", ") + ")");
}

module.exports = { PULL_REQUEST, FULL, viewports, rules, offlineBuild, eachView, lintSite };
