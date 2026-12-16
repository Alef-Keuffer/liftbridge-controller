// comment standard, Q6, Q10
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const MARKER = /\b(TODO|FIXME|XXX|HACK)\b/;
const CODE_LIKE = /[;{}]$/;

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
    } else if (MARKER.test(text.split(/\s\/\/\s/).slice(1).join(" "))) {
      found.push(`${i + 1}: ${text}`);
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
    assert.deepEqual(offences(`run(); // ${marker} later\n`), [`1: run(); // ${marker} later`]);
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
  assert.deepEqual(offences('// The drawer opens a tab.\nconst s = "http://x/TODO;";\nf({});\n'), []);
});

const ROOT = path.join(__dirname, "..");
const SHOWCASE = path.join(ROOT, "showcase");
const PAGES = fs
  .readdirSync(SHOWCASE, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(SHOWCASE, entry.name, "browser.test.js")))
  .map((entry) => "showcase/" + entry.name);

test("the page folders are found by their browser.test.js", () => {
  for (const page of ["overview", "simulation", "traceability", "compare", "verification", "specification", "process"]) {
    assert.ok(PAGES.includes("showcase/" + page), page);
  }
});

for (const folder of ["site", ...PAGES]) {
  test(`no ${folder}/*.js file has a TODO-style or code-like comment line`, () => {
    const dir = path.join(ROOT, folder);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));
    assert.ok(files.length > 0);
    const found = files.flatMap((f) =>
      offences(fs.readFileSync(path.join(dir, f), "utf8")).map((o) => `${folder}/${f}:${o}`)
    );
    assert.deepEqual(found, []);
  });
}
