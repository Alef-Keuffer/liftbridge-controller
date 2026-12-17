"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { skip } = require("../harness.js");
const { viewports, rules, offlineBuild, lintSite } = require("./lint.js");

const SITE_TIMEOUT_MS = 30 * 60 * 1000;

// Site polish, Q4, Q8, Q12
test("Every page of the offline build passes every lint rule, at each viewport in both themes", { skip, timeout: SITE_TIMEOUT_MS }, async (t) => {
  const only = process.env.LINT_RULES ? process.env.LINT_RULES.split(",") : null;
  assert.deepEqual(await lintSite(t, offlineBuild(), viewports(), only), []);
});

// Site polish, Q11a
test("A rule is a file of rules/, found without a registry", () => {
  assert.ok(rules().some((r) => r.name === "console" && typeof r.check === "function"));
});
