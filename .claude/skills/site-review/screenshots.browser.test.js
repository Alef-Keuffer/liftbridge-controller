"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { skip } = require("../../../showcase/build/harness.js");
const { PULL_REQUEST } = require("../../../showcase/build/lint/lint.js");
const { screenshotSite } = require("./screenshots.js");

const FIXTURE = path.join(__dirname, "fixture");
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

// Site polish, Q5
test("Every page is screenshotted at each viewport in both themes, a tall page in tiles", { skip }, async (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-shots-"));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const shots = await screenshotSite(FIXTURE, out, PULL_REQUEST.slice(0, 1));
  assert.deepEqual(shots, ["index/390x844-light-1.png", "index/390x844-light-2.png",
    "index/390x844-dark-1.png", "index/390x844-dark-2.png"]);
  for (const shot of shots) {
    const png = fs.readFileSync(path.join(out, shot));
    assert.deepEqual(png.subarray(0, 4), PNG);
    assert.equal(png.readUInt32BE(16), 390);
  }
});
