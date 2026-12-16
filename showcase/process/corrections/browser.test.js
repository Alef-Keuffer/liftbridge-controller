"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, staticSite, skip } = require("../../build/harness.js");

test("Agent corrections show each example's fields and cited lines offline", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-corrections-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  const get = (expr) => browser.evalOrNull(expr);
  await browser.go(base + "process/corrections/index.html");
  await browser.until("document.querySelector('header [aria-current]')?.textContent === 'Process'", "Process marked current");
  const records = JSON.parse(fs.readFileSync(path.join(__dirname, "claims.json"), "utf8"));
  assert.equal(await get("document.querySelectorAll('article').length"), records.length);
  assert.equal(await get("document.querySelectorAll('article details.evidence').length"),
    records.reduce((n, r) => n + r.evidence.length, 0));
  assert.deepEqual(await get("[...document.querySelector('#rust-give-up-race dl').children].filter(e => e.tagName === 'DT').map(e => e.textContent)"),
    ["Proposed", "Defect", "Found by", "How it was found", "Resolution", "Evidence"]);
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8" }).trim();
  const evidence = "document.querySelector('#rust-give-up-race details.evidence')";
  await get(evidence + ".querySelector('summary').click(), true");
  assert.match(await get(evidence + ".querySelector('blockquote').innerText"),
    /^agent-log\/2026-12-07-0811Z-rust-give-up\.md:16\n/);
  assert.match(await get(evidence + ".querySelector('a').href"),
    new RegExp("/blob/" + head + "/agent-log/2026-12-07-0811Z-rust-give-up\\.md\\?plain=1#L16$"));
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
