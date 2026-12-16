// The mechanical cases of AGENTS.md's Comments rule (comment standard, Q6, Q10) in site/*.js.
// Run with `node --test 'site/*.test.js'`.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const MARKER = /\b(TODO|FIXME|XXX|HACK)\b/;
const CODE_LIKE = /[;{}]$/;

// Each comment line of `source` that breaks the rule, as "<line>: <text>".
function offences(source) {
  const found = [];
  let inBlock = false;
  source.split("\n").forEach((line, i) => {
    const text = line.trim();
    let comment = null;
    if (inBlock) {
      comment = text.replace(/\*\/.*$/, "").replace(/^\*\s?/, "");
      inBlock = !text.includes("*/");
    } else if (text.startsWith("//")) {
      comment = text.slice(2);
    } else if (text.startsWith("/*")) {
      comment = text.slice(2).replace(/\*\/.*$/, "");
      inBlock = !text.includes("*/");
    }
    if (comment === null) return;
    comment = comment.trim();
    if (MARKER.test(comment) || CODE_LIKE.test(comment)) found.push(`${i + 1}: ${text}`);
  });
  return found;
}

test("a TODO, FIXME, XXX or HACK comment is an offence", () => {
  for (const marker of ["TODO", "FIXME", "XXX", "HACK"]) {
    assert.deepEqual(offences(`const a = 1;\n// ${marker} later\n`), [`2: // ${marker} later`]);
  }
  assert.deepEqual(offences("/**\n * TODO later\n */\n"), ["2: * TODO later"]);
});

test("a comment line ending in ; { or } looks like code and is an offence", () => {
  assert.deepEqual(offences("// const a = 1;\n//   if (a) {\n// }\n"), [
    "1: // const a = 1;",
    "2: //   if (a) {",
    "3: // }",
  ]);
  assert.deepEqual(offences("/* run(); */\n"), ["1: /* run(); */"]);
});

test("prose comments and code are not offences", () => {
  assert.deepEqual(offences('// The drawer opens a tab.\nconst s = "// TODO;";\nf({});\n'), []);
});

test("no site/*.js file has a TODO-style or code-like comment line", () => {
  const files = fs.readdirSync(__dirname).filter((f) => f.endsWith(".js"));
  assert.ok(files.includes("source.js"));
  const found = files.flatMap((f) => offences(fs.readFileSync(path.join(__dirname, f), "utf8")).map((o) => `${f}:${o}`));
  assert.deepEqual(found, []);
});
