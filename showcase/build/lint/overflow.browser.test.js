"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { skip } = require("../harness.js");
const { PULL_REQUEST, lintSite } = require("./lint.js");

test("The overflow rule fails on a page wider than the viewport", { skip }, async (t) => {
  const problems = await lintSite(t, path.join(__dirname, "fixtures", "overflow"), PULL_REQUEST.slice(0, 1), ["overflow"]);
  assert.deepEqual(problems, ["index.html overflow: the page is 540 px wide in a 390 px viewport (at 390×844 light, 390×844 dark)"]);
});
