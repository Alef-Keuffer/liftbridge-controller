"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { accounts, fill } = require("./render.js");

const REPO = path.resolve(__dirname, "../../..");
const SOURCE = fs.readFileSync(path.join(REPO, "RETROSPECTIVE.md"), "utf8");
const PAGE = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");

const words = (text) => text.replace(/\s+/g, " ").trim();
const entities = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
const shown = (html) => words(html.replace(/<p class="byline">[^<]*<\/p>/g, "").replace(/<[^>]+>/g, "")
  .replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => entities[name]));
const unmarked = (markdown) => words(markdown.replace(/^#+ |^- |^\d+\. /gm, "")
  .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|`/g, ""));

test("the page shows the current RETROSPECTIVE.md: run node showcase/process/retrospectives/render.js", () => {
  assert.equal(fill(PAGE, SOURCE), PAGE);
});

test("the accounts hold the whole retrospective, word for word", () => {
  assert.equal(shown(accounts(SOURCE)), unmarked(SOURCE));
});

test("each account opens with its own heading and author", () => {
  const html = accounts(SOURCE);
  const articles = [...html.matchAll(/<article aria-labelledby="([^"]+)">\s*<h(\d) id="\1">([^<]+)<\/h\2>\s*<p class="byline">([^<]+)<\/p>/g)]
    .map((m) => [m[1], m[2], m[3], m[4]]);
  assert.deepEqual(articles, [
    ["retrospective", "2", "Retrospective", "By the team"],
    ["alef-keuffer", "3", "Alef Keuffer", "By Alef Keuffer"],
    ["diogo-ferreira", "3", "Diogo Ferreira", "By Diogo Ferreira"],
    ["luís-arruda", "3", "Luís Arruda", "By Luís Arruda"],
  ]);
  assert.match(html, /<h2 id="personal-reflections">Personal reflections<\/h2>/);
  assert.match(html, /<h4 id="what-i-would-change-the-prose-as-the-authority">/);
});

test("a summary point quotes the one line it rests on, opens it on GitHub and in its account", () => {
  const page = fill('<section id="accounts"></section>\n<dd><a data-quote="needed dedicated review-fix sessions">Fix sessions</a></dd>', SOURCE);
  const [cited] = page.match(/<details class="evidence"[\s\S]*?<\/details>/);
  assert.match(cited, /<summary>Fix sessions <small>RETROSPECTIVE\.md:109<\/small><\/summary>/);
  assert.match(cited, /<blockquote><code>RETROSPECTIVE\.md:109<\/code> .*<mark>needed dedicated review-fix sessions<\/mark>/);
  assert.match(cited, /href="https:\/\/github.com\/Alef-Keuffer\/liftbridge-controller\/blob\/main\/RETROSPECTIVE.md\?plain=1#L109"/);
  assert.match(cited, /<a href="#diogo-ferreira">In Diogo Ferreira’s account<\/a>/);
  assert.equal(fill(page, SOURCE), page);
  assert.throws(() => fill('<section id="accounts"></section><a data-quote="SPEC.md">x</a>', SOURCE), /\d+ lines of RETROSPECTIVE\.md hold "SPEC\.md"/);
});

test("repository links open on GitHub and in-page links keep their anchors", () => {
  const html = accounts(SOURCE);
  assert.match(html, /href="https:\/\/github.com\/Alef-Keuffer\/liftbridge-controller\/blob\/main\/SPEC.md"/);
  assert.match(html, /href="#diogo-ferreira"/);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(anchor), anchor);
  assert.equal(new Set(ids).size, ids.length);
});
