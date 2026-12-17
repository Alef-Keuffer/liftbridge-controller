"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { skip } = require("../harness.js");
const { PULL_REQUEST, lintSite } = require("./lint.js");

test("The linked-ids rule fails on a link to an id that its page never shows, here or rendered later elsewhere", { skip }, async (t) => {
  const problems = await lintSite(t, path.join(__dirname, "fixtures", "linked-ids"), PULL_REQUEST.slice(0, 1), ["linked-ids"]);
  const at = " (at 390×844 light, 390×844 dark)";
  assert.deepEqual(problems.sort(), [
    "index.html linked-ids: #gone shows no #gone" + at,
    "index.html linked-ids: other.html#absent shows no #absent" + at,
    "index.html linked-ids: other.html#q=P1%20P9%20T shows no #id-P9" + at,
    "index.html linked-ids: other.html#q=P1&at=P1.4 shows no #at-P1.4" + at,
  ]);
});
