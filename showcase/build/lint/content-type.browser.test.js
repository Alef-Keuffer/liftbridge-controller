"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { skip } = require("../harness.js");
const { PULL_REQUEST, lintSite } = require("./lint.js");

// Site polish, Q4, defect 2
test("The content-type rule fails on a link that opens raw Markdown or JSON, but not on a download", { skip }, async (t) => {
  const problems = await lintSite(t, path.join(__dirname, "fixtures", "content-type"), PULL_REQUEST.slice(0, 1), ["content-type"]);
  const at = " (at 390×844 light, 390×844 dark)";
  assert.deepEqual(problems.map((p) => p.replace(/http:\/\/127\.0\.0\.1:\d+/, "")).sort(), [
    "index.html content-type: /liftbridge-controller/data.json opens as application/json, not a page" + at,
    "index.html content-type: /liftbridge-controller/notes.md opens as text/plain, not a page" + at,
  ]);
});
