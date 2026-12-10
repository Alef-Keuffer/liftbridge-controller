// Tests of the source panel's pure part (ADR-0015, source panel amendment;
// grilling record, Source panel Q6, Q21, Q22). Run with `node --test site/`.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { blocks, blockAt, segments, language } = require("./source-core.js");

const lines = (text) => text.split("\n");

test("blank lines bound the blocks", () => {
  const text = lines("a\nb\n\nc\n\n\nd\ne\nf");
  assert.deepEqual(blocks(text), [[1, 2], [4, 4], [7, 9]]);
});

test("a fence is one block, blank lines inside it included", () => {
  const text = lines("Intro\n\n```mermaid\nA --> B\n\nB --> C\n```\nafter\n\nend");
  assert.deepEqual(blocks(text), [[1, 1], [3, 8], [10, 10]]);
});

test("a fence opened with tildes closes only with tildes", () => {
  const text = lines("~~~\n```\n\nx\n~~~\n\ny");
  assert.deepEqual(blocks(text), [[1, 5], [7, 7]]);
});

test("an unclosed fence runs to the end of the file", () => {
  assert.deepEqual(blocks(lines("a\n\n```\nb\n\nc")), [[1, 1], [3, 6]]);
});

test("a line maps to the block that holds it", () => {
  const text = lines("a\nb\n\nc\n```\n\n```");
  assert.deepEqual(blockAt(text, 2), [1, 2]);
  assert.deepEqual(blockAt(text, 6), [4, 7]);
});

test("a blank line outside any block is its own block", () => {
  assert.deepEqual(blockAt(lines("a\n\nb"), 2), [2, 2]);
});

test("a line beyond the file is clamped to its last line", () => {
  assert.deepEqual(blockAt(lines("a\n\nb\nc"), 9), [3, 4]);
});

test("a Markdown file splits into Markdown and each fence body in its own language", () => {
  const text = lines("# T\n\n```mermaid\nA-->B\n```\nx\n```\nplain\n```");
  assert.deepEqual(segments(text, "markdown"), [
    { lang: "markdown", start: 1, end: 3 },
    { lang: "mermaid", start: 4, end: 4 },
    { lang: "markdown", start: 5, end: 7 },
    { lang: "", start: 8, end: 8 },
    { lang: "markdown", start: 9, end: 9 },
  ]);
});

test("a file in another language is one segment", () => {
  assert.deepEqual(segments(lines("x\n```\ny"), "ada"), [{ lang: "ada", start: 1, end: 3 }]);
});

test("the language follows the file extension", () => {
  assert.equal(language("ada/src/road_controller.adb"), "ada");
  assert.equal(language("ada/tests/src/road_tests.ads"), "ada");
  assert.equal(language("SPEC.md"), "markdown");
  assert.equal(language("model/LiftBridge.tla"), "tla");
  assert.equal(language("README"), "");
});
