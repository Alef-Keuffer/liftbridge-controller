"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { skip } = require("../harness.js");
const { PULL_REQUEST, lintSite } = require("./lint.js");

test("The anchor rule fails on a link whose target lands under sticky boxes or is rendered after the jump, and on overlapping sticky boxes", { skip }, async (t) => {
  const problems = await lintSite(t, path.join(__dirname, "fixtures", "anchor"), PULL_REQUEST.slice(0, 1), ["anchor"]);
  const at = " (at 390×844 light, 390×844 dark)";
  assert.deepEqual(problems.sort(), [
    "index.html anchor: #covered: #covered lands under header, div.bar" + at,
    "index.html anchor: #covered: div.bar overlaps header" + at,
    "index.html anchor: #fine: div.bar overlaps header" + at,
    "index.html anchor: #late: #late lands out of view" + at,
  ]);
});
