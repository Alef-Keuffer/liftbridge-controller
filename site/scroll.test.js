// Step never moves the page (grilling record, Step scroll, Q1, Q4, Q9): no site file
// may call scrollIntoView, which scrolls the window as well as the box it is in.
// Run with `node --test 'site/*.test.js'`.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("no site/*.js or site/*.html file calls scrollIntoView", () => {
  const files = fs.readdirSync(__dirname).filter((f) => /\.(js|html)$/.test(f) && f !== path.basename(__filename));
  assert.ok(files.includes("player.html"));
  const offenders = files.filter((f) => fs.readFileSync(path.join(__dirname, f), "utf8").includes("scrollIntoView"));
  assert.deepEqual(offenders, []);
});
