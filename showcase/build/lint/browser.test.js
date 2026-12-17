"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { skip } = require("../harness.js");
const { PULL_REQUEST, viewports, rules, offlineBuild, lintSite } = require("./lint.js");

const SITE_TIMEOUT_MS = 30 * 60 * 1000;

// Site polish, Q4, Q8, Q12
test("Every page of the offline build passes every lint rule, at each viewport in both themes", { skip, timeout: SITE_TIMEOUT_MS }, async (t) => {
  assert.deepEqual(await lintSite(t, offlineBuild(), viewports()), []);
});

// Site polish, Q11a
test("A rule is a file of rules/, found without a registry", () => {
  assert.ok(rules().some((r) => r.name === "console" && typeof r.check === "function"));
});

test("The console rule fails on a page with a console error, an exception and a missing file", { skip }, async (t) => {
  const problems = await lintSite(t, path.join(__dirname, "fixtures", "console"), PULL_REQUEST.slice(0, 1), ["console"]);
  const at = " (at 390×844 light, 390×844 dark)";
  assert.deepEqual(problems.map((p) => p.replace(/http:\/\/127\.0\.0\.1:\d+/, "")).sort(), [
    "index.html console: HTTP 404 /liftbridge-controller/missing.png" + at,
    "index.html console: console.error fixture error" + at,
    "index.html console: exception ReferenceError: Cannot access 'ready' before initialization" + at,
  ]);
});
