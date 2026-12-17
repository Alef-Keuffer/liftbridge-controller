"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { skip } = require("../harness.js");
const { PULL_REQUEST, lintSite } = require("./lint.js");

test("The contrast rule fails on text below AA against its background, a sibling box included, and passes text on its own background; skips inactive and hidden text", { skip }, async (t) => {
  const problems = await lintSite(t, path.join(__dirname, "fixtures", "contrast"), PULL_REQUEST.slice(0, 1), ["contrast"]);
  assert.deepEqual(problems.sort(), [
    "index.html contrast: \"Dim in dark\" #444444 on #111111 1.93:1, needs 4.5:1 (at 390×844 dark)",
    "index.html contrast: \"Faint text\" #999999 on #ffffff 2.84:1, needs 4.5:1 (at 390×844 light)",
    "index.html contrast: \"On a box\" #cccccc on #585858 4.43:1, needs 4.5:1 (at 390×844 light, 390×844 dark)",
  ]);
});
