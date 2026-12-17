"use strict";

// Fails on a link of the site to an element that its page never shows: a fragment names an
// element id, and a Traceability address names its cards (`q=P1 T5` shows #id-P1 and #id-T5) and
// captured lines (`at=T5.0` lands on #at-T5.0). Another page is rendered in its own tab, once.
// Site polish, Q4; defect 15
const { LINKS, field, inTab, settled } = require("./anchor.js");

const WHOLE_ID = /^(AS|[A-Z])\d+$/;
const DESKTOP = { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false, dark: false };
const shown = new Map();

const MISSING = (ids) => `${JSON.stringify(ids)}.filter((id) => !document.getElementById(id))`;

// The element ids a fragment names; none for a fragment that only carries state (`step=8`).
function targets(hash) {
  if (!hash.includes("=")) return [decodeURIComponent(hash)];
  const at = field(hash, "at");
  return field(hash, "q").split(/[\s,;]+/).filter((w) => WHOLE_ID.test(w)).map((w) => "id-" + w)
    .concat(at ? ["at-" + at] : []);
}

async function missingOn(browser, page, ids) {
  const key = page + " " + ids.join(" ");
  if (!shown.has(key)) {
    shown.set(key, inTab(browser, page, DESKTOP, async (evaluate) => {
      await settled(evaluate, "document.readyState === 'complete' && " + MISSING(ids) + ".length === 0");
      return evaluate(MISSING(ids));
    }));
  }
  return new Set(await shown.get(key));
}

async function check({ browser, page }) {
  const here = page.split("#")[0];
  const links = (await browser.evalOrNull(LINKS)).map((l) => ({ ...l, ids: targets(l.hash) })).filter((l) => l.ids.length);
  const pages = [...new Set(links.map((l) => l.page))];
  const missing = new Map();
  for (const p of pages) {
    const ids = [...new Set(links.filter((l) => l.page === p).flatMap((l) => l.ids))].sort();
    missing.set(p, p === here ? new Set(await browser.evalOrNull(MISSING(ids))) : await missingOn(browser, p, ids));
  }
  return [...new Set(links.flatMap((l) => l.ids.filter((id) => missing.get(l.page).has(id))
    .map((id) => l.href + " shows no #" + id)))];
}

module.exports = { check };
