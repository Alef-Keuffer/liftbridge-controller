"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { skip } = require("../harness.js");
const { PULL_REQUEST, lintSite } = require("./lint.js");

test("The placeholder rule fails on a loading placeholder left visible once the page has loaded", { skip }, async (t) => {
  const problems = await lintSite(t, path.join(__dirname, "fixtures", "placeholder"), PULL_REQUEST.slice(0, 1), ["placeholder"]);
  assert.deepEqual(problems, ["index.html placeholder: \"Loading capture…\" in p#status (at 390×844 light, 390×844 dark)"]);
});
