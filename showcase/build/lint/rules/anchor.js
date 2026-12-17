"use strict";

// Follows each link of the page to an anchor of the site, a fragment naming an element or a
// Traceability address landing on a captured line (`at=T5.0` lands on #at-T5.0), and fails when
// the target lands out of view, under a sticky or fixed box, or when two stuck boxes overlap. Each
// landing runs in a fresh tab at the page's viewport and theme, once per viewport.
// Site polish, Q4, Q10; defects 5, 6 and 7
const { WAIT_MS } = require("../../harness.js");

const QUIET_MS = 1000;
const POLL_MS = 100;
// Navigation drops the page's context under an evaluation; any other CDP error is a failure.
const CONTEXT_LOST = /Cannot find context|context was destroyed|navigated or closed/;
const landed = new Map();

// The page's links within the site that carry a fragment: [{ href as written, url, page, hash }].
const LINKS = `[...document.querySelectorAll("a[href]")]
  .filter((a) => a.origin === location.origin && a.hash.length > 1)
  .map((a) => ({ href: a.getAttribute("href"), url: a.href, page: a.href.split("#")[0], hash: a.hash.slice(1) }))`;

// The value of one field of a fragment that carries state (`q=T5&at=T5.0`), "" when absent.
function field(hash, key) {
  const found = hash.split("&").find((f) => f.startsWith(key + "="));
  return found ? decodeURIComponent(found.slice(key.length + 1)) : "";
}

// The element a fragment lands on: the one it names, or a Traceability captured line; none for a
// fragment that only carries state (`step=8`, `q=T5`).
function anchorOf(hash) {
  if (!hash.includes("=")) return decodeURIComponent(hash);
  const at = field(hash, "at");
  return at ? "at-" + at : null;
}

const VIEWPORT = `({ width: innerWidth, height: innerHeight, deviceScaleFactor: devicePixelRatio,
  mobile: innerWidth < 600, dark: matchMedia("(prefers-color-scheme: dark)").matches })`;

// Where the target is, rounded, and what it lands under: null until it exists and is laid out.
const landing = (id) => `(() => {
  const name = (e) => e.localName + (e.id ? "#" + e.id : "") + (e.classList[0] ? "." + e.classList[0] : "");
  const stuck = (e) => ["sticky", "fixed"].includes(getComputedStyle(e).position);
  const box = (e) => e.getClientRects()[0];
  // A box rounded to whole pixels may meet its neighbour by a fraction of one.
  const meets = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const target = document.getElementById(${JSON.stringify(id)});
  if (document.readyState !== "complete" || !target || !box(target)) return null;
  const at = box(target);
  const boxes = [...document.querySelectorAll("body *")].filter((e) => stuck(e) && box(e) && e.getBoundingClientRect().height);
  const apart = (a, b) => !a.contains(b) && !b.contains(a);
  const overlaps = [];
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    if (apart(a, b) && meets(a.getBoundingClientRect(), b.getBoundingClientRect())) overlaps.push(name(b) + " overlaps " + name(a));
  }));
  return {

    // The top lands in the upper half, or the whole target shows where the page cannot scroll further.
    inView: at.top >= -1 && (at.top < innerHeight / 2 || at.bottom <= innerHeight + 1),
    under: boxes.filter((b) => apart(b, target) && meets(b.getBoundingClientRect(), at)).map(name),
    overlaps,
  };
})()`;

// Runs use(evaluate) in a new tab showing url at viewport ({ width, height, deviceScaleFactor,
// mobile, dark }), then closes the tab; evaluate(expression) returns its value, null while the
// tab navigates or when it throws.
async function inTab(browser, url, viewport, use) {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  try {
    const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
    const { dark, ...metrics } = viewport;
    await browser.send("Emulation.setDeviceMetricsOverride", metrics, sessionId);
    await browser.send("Emulation.setEmulatedMedia",
      { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, sessionId);
    await browser.send("Page.navigate", { url }, sessionId);
    return await use(async (expression) => {
      let r;
      try {
        r = await browser.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId);
      } catch (e) {
        if (CONTEXT_LOST.test(e.message)) return null;
        throw e;
      }
      return r.exceptionDetails ? null : r.result.value;
    });
  } finally {
    await browser.send("Target.closeTarget", { targetId });
  }
}

// The last value of `expression` once it has kept the same value for QUIET_MS, or once
// WAIT_MS has passed.
async function settled(evaluate, expression) {
  const end = Date.now() + WAIT_MS;
  let value = await evaluate(expression);
  let since = Date.now();
  while (Date.now() < end && Date.now() - since < QUIET_MS) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    const next = await evaluate(expression);
    if (JSON.stringify(next) !== JSON.stringify(value)) {
      value = next;
      since = Date.now();
    }
  }
  return value;
}

async function land(browser, url, id, viewport) {
  const got = await inTab(browser, url, viewport, (evaluate) => settled(evaluate, landing(id)));
  if (!got) return ["#" + id + " is never shown"];
  const problems = got.overlaps.slice();
  if (!got.inView) problems.push("#" + id + " lands out of view");
  if (got.under.length) problems.push("#" + id + " lands under " + got.under.join(", "));
  return problems;
}

async function check({ browser }) {
  const viewport = await browser.evalOrNull(VIEWPORT);
  const found = [];
  for (const { href, url, hash } of await browser.evalOrNull(LINKS)) {
    const id = anchorOf(hash);
    if (!id) continue;
    // A landing is measured once per viewport: the theme moves no box.
    const key = url + " " + viewport.width + "×" + viewport.height;
    if (!landed.has(key)) landed.set(key, land(browser, url, id, viewport));
    found.push(...(await landed.get(key)).map((p) => href + ": " + p));
  }
  return [...new Set(found)];
}

module.exports = { check, LINKS, field, inTab, settled };
