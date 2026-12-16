"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, staticSite, skip, sendKey } = require("../../build/harness.js");

const ACCOUNTS = ["retrospective", "alef-keuffer", "diogo-ferreira", "luís-arruda"];
const PAGE = "process/retrospectives/index.html";

const pressEnter = async (browser) => {
  for (const type of ["keyDown", "keyUp"]) {
    await browser.send("Input.dispatchKeyEvent",
      { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: type === "keyDown" ? "\r" : undefined },
      browser.session);
  }
};

test("Retrospectives reads offline, by keyboard and by direct link to each account", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-retrospectives-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  await browser.send("Emulation.setDeviceMetricsOverride",
    { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + PAGE);
  await browser.until("document.querySelector('header [aria-current]')?.textContent === 'Process'", "Process marked current");

  for (const id of ACCOUNTS) {
    assert.ok(await browser.evalOrNull(`document.getElementById('${id}').closest('article').innerText.length > 1000`), id);
  }
  assert.match(await browser.evalOrNull("document.getElementById('diogo-ferreira').closest('article').innerText"),
    /By Diogo Ferreira\n+I owned the Java 21 implementation \(java\/\) and ran my sessions in Antigravity without external skills\./);

  assert.equal(await browser.evalOrNull("document.querySelectorAll('#difficulties details.evidence').length"), 24);
  assert.equal(await browser.evalOrNull("document.querySelectorAll('[data-excerpt]').length"), 0);
  assert.match(await browser.evalOrNull("document.querySelector('#difficulties details.evidence blockquote').textContent"),
    /^RETROSPECTIVE\.md:14 /);

  let focused = "";
  for (let i = 0; i < 40 && focused !== "Diogo Ferreira"; i++) {
    await sendKey(browser, "Tab", 9);
    focused = await browser.evalOrNull("document.activeElement.closest('.accounts-nav') ? document.activeElement.textContent : ''");
  }
  assert.equal(focused, "Diogo Ferreira", "Tab reaches the account navigation");
  assert.notEqual(await browser.evalOrNull("getComputedStyle(document.activeElement).outlineStyle"), "none");
  await pressEnter(browser);
  await browser.until("location.hash === '#diogo-ferreira'", "Enter to follow the account link");
  await browser.evalOrNull("document.querySelector('#difficulties summary').focus(), true");
  await pressEnter(browser);
  assert.equal(await browser.evalOrNull("document.querySelector('#difficulties details').open"), true);

  for (const id of ACCOUNTS) {
    await browser.go(base + PAGE + "#" + encodeURIComponent(id));
    await browser.until(`document.querySelector(':target')?.id === '${id}'`, "#" + id + " targeted");
    await browser.until(`(r => r.top >= 0 && r.top < innerHeight / 3)(document.getElementById('${id}').getBoundingClientRect())`,
      "#" + id + " near the top of the window");
  }
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
