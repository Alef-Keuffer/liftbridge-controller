// Tests of the pages' shared helpers (page.js): a captured JSON file, fetched as every page
// fetches it (ADR-0015: revalidated, as a cached copy may predate the deploy).
// Run with `node --test 'site/*.test.js'`.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { json } = require("./page.js");

// A fetch that answers `status` with `body`, and records what it was asked.
function fakeFetch(t, status, body) {
  const asked = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (path, options) => {
    asked.push([path, options]);
    return { ok: status >= 200 && status < 300, status, statusText: status === 404 ? "Not Found" : "OK", json: async () => body };
  };
  t.after(() => { globalThis.fetch = real; });
  return asked;
}

test("a captured JSON file is read, revalidated", async (t) => {
  const asked = fakeFetch(t, 200, { sha: "abc" });
  assert.deepEqual(await json("runs/index.json"), { sha: "abc" });
  assert.deepEqual(asked, [["runs/index.json", { cache: "no-cache" }]]);
});

test("a missing file rejects with its status, or with the page's own words", async (t) => {
  fakeFetch(t, 404, null);
  await assert.rejects(json("runs/ids.json"), { message: "404 Not Found" });
  await assert.rejects(json("runs/s1.json", "no captured Ada/SPARK run for s1"), { message: "no captured Ada/SPARK run for s1" });
});
