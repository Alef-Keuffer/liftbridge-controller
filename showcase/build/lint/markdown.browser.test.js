"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { skip } = require("../harness.js");
const { PULL_REQUEST, lintSite } = require("./lint.js");

// Site polish, Q4, Q2a
test("The markdown rule fails on a link, bold and code left as Markdown syntax, outside code", { skip }, async (t) => {
  const problems = await lintSite(t, path.join(__dirname, "fixtures", "markdown"), PULL_REQUEST.slice(0, 1), ["markdown"]);
  const at = " (at 390×844 light, 390×844 dark)";
  assert.deepEqual(problems.sort(), [
    "index.html markdown: Markdown syntax \"**bold**\" in \"Some **bold** text.\"" + at,
    "index.html markdown: Markdown syntax \"[the retrospective](RETROSPECTIVE.md#what-worked-well)\" in \"Raw link: see [the retrospective](RETROSPECTIVE.md#what-worked-well).\"" + at,
    "index.html markdown: Markdown syntax \"`Revoke`\" in \"Raw code: the `Revoke` message.\"" + at,
  ]);
});
