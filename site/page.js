// The pages' shared helpers (Site for grading, #255): one way to make an element and one
// way to read a captured JSON file, for every page. `node --test 'site/*.test.js'` tests
// `json` (page.test.js).
//
//   Page.el(tag, cls, text);   // a new element, its class and text optional
//   Page.json(path, missing);  // the parsed file; rejects with `missing`, or its status, when absent
//   Page.reason(reason);       // a coverage reason's nodes: its text, then its source linked
(function (root) {
  "use strict";

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // Revalidated, not taken from the cache: a cached copy may predate the deploy (ADR-0015).
  async function json(path, missing) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(missing || res.status + " " + res.statusText);
    return res.json();
  }

  // A kind's coverage reason ({ text, source, href }, as SourceCore.coverageCounts gives
  // it), for the landing page and the trace page alike (site coverage gaps, Q4, Q5).
  function reason(r) {
    const a = el("a", "", r.source);
    a.href = r.href;
    return [". " + r.text + " (", a, ")."];
  }

  const api = { el, json, reason };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Page = api;
})(this);
