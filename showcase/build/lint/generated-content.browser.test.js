"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { skip } = require("../harness.js");
const { PULL_REQUEST, lintSite } = require("./lint.js");

test("The generated-content rule fails on words appended to link text, not on the ↗ marker", { skip }, async (t) => {
  const problems = await lintSite(t, path.join(__dirname, "fixtures", "generated-content"), PULL_REQUEST.slice(0, 1), ["generated-content"]);
  assert.deepEqual(problems, ["index.html generated-content: a.offline ::after adds \" (requires internet)\" (at 390×844 light, 390×844 dark)"]);
});
