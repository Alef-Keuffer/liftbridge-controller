"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { accounts, fill, teamOf } = require("./render.js");

const REPO = path.resolve(__dirname, "../../..");
const SOURCE = fs.readFileSync(path.join(REPO, "RETROSPECTIVE.md"), "utf8");
const CONTEXT = {
  team: teamOf(fs.readFileSync(path.join(REPO, "AGENT_LOG.md"), "utf8")),
  revision: "0123456789abcdef0123456789abcdef01234567",
  date: "2026-12-16",
};
const PAGE = '<nav><a href="#diogo-ferreira">Diogo</a></nav><section id="accounts"></section>\n';

const words = (text) => text.replace(/\s+/g, " ").trim();
const entities = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
const shown = (html) => words(html.replace(/<p class="(byline|source)">[\s\S]*?<\/p>/g, "").replace(/<[^>]+>/g, "")
  .replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => entities[name]));
const unmarked = (markdown) => words(markdown.replace(/^#+ |^- |^\d+\. /gm, "")
  .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|`/g, ""));
const quiet = (message) => assert.fail(message);

test("the accounts hold the whole retrospective, word for word", () => {
  assert.equal(shown(accounts(SOURCE, CONTEXT)), unmarked(SOURCE));
});

test("each account opens with its own heading and author", () => {
  const html = accounts(SOURCE, CONTEXT);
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

test("the accounts name their revision, and repository links open at it on GitHub", () => {
  const html = accounts(SOURCE, CONTEXT);
  assert.match(html, /<p class="source"><a href="https:\/\/github.com\/Alef-Keuffer\/liftbridge-controller\/blob\/0123456789abcdef0123456789abcdef01234567\/RETROSPECTIVE.md">RETROSPECTIVE.md<\/a> at 2026-12-16 \/ 0123456<\/p>/);
  assert.match(html, /href="https:\/\/github.com\/Alef-Keuffer\/liftbridge-controller\/blob\/0123456789abcdef0123456789abcdef01234567\/SPEC.md"/);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test("a summary point quotes the one line it rests on, opens it on GitHub and in its account", () => {
  const page = fill(PAGE + '<dd><a data-quote="needed dedicated review-fix sessions">Fix sessions</a></dd>', SOURCE, CONTEXT, quiet);
  const [cited] = page.match(/<dd><details class="evidence">[\s\S]*?<\/details><\/dd>/);
  assert.match(cited, /<summary>Fix sessions <small>RETROSPECTIVE\.md:109<\/small><\/summary>/);
  assert.match(cited, /<blockquote><code>RETROSPECTIVE\.md:109<\/code> .*<mark>needed dedicated review-fix sessions<\/mark>/);
  assert.match(cited, /href="https:\/\/github.com\/Alef-Keuffer\/liftbridge-controller\/blob\/0123456789abcdef0123456789abcdef01234567\/RETROSPECTIVE.md\?plain=1#L109"/);
  assert.match(cited, /<a href="#diogo-ferreira">In Diogo Ferreira’s account<\/a>/);
});

test("a point whose text is not on exactly one line, and a link to an absent account, are left out for review", () => {
  const warned = [];
  const older = SOURCE.slice(0, SOURCE.indexOf("### Diogo Ferreira"));
  const page = fill(PAGE + '<dd><a data-quote="SPEC.md">Many</a></dd><dd><a data-quote="no such words">None</a></dd>',
    older, CONTEXT, (message) => warned.push(message));
  assert.doesNotMatch(page, /data-quote|<dd>/);
  assert.match(warned[0], /^Review "SPEC\.md": \d+ lines of RETROSPECTIVE\.md at 0123456 hold it; point left out$/);
  assert.equal(warned[1], 'Review "no such words": 0 lines of RETROSPECTIVE.md at 0123456 hold it; point left out');
  assert.deepEqual(warned.slice(2).sort(), [
    "Review #diogo-ferreira: no such heading at 0123456",
    "Review #mistakes-and-running-without-skills: no such heading at 0123456",
  ]);
});

test("every summary point and in-page link resolves in the current RETROSPECTIVE.md: update a reworded data-quote", () => {
  const warned = [];
  fill(fs.readFileSync(path.join(__dirname, "index.html"), "utf8"), SOURCE, CONTEXT, (message) => warned.push(message));
  assert.deepEqual(warned, []);
});

test("a page with no accounts section is refused", () => {
  assert.throws(() => fill("<main></main>", SOURCE, CONTEXT, quiet), /no <section id="accounts">/);
});
