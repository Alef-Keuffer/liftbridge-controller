"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { skip } = require("../harness.js");
const { PULL_REQUEST, lintSite } = require("./lint.js");

test("The sticky-header rule fails on a long table whose header scrolls away, sits in a scroll box, meets a sticky box or is missing", { skip }, async (t) => {
  const problems = await lintSite(t, path.join(__dirname, "fixtures", "sticky-header"), PULL_REQUEST.slice(0, 1), ["sticky-header"]);
  const at = " (at 390×844 light, 390×844 dark)";
  assert.deepEqual(problems.sort(), [
    "index.html sticky-header: table \"boxed\": its header scrolls out of view" + at,
    "index.html sticky-header: table \"covered\": its header meets header" + at,
    "index.html sticky-header: table \"headless\" has no header row" + at,
    "index.html sticky-header: table \"plain\": its header scrolls out of view" + at,
  ]);
});
