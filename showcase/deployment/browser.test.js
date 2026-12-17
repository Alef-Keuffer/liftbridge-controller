"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, BOOKMARKS, open, shown, checkBookmarks, staticSite, skip } = require("../build/harness.js");

const VERSION = "rehearsal000";
const FRAME = "document.querySelector('#stage iframe:not([hidden])')";

function deployment(t, state) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-pages-" + state + "-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const out = path.join(root, "artifact");
  execFileSync("python3", [path.join(REPO, "showcase", "build", "build.py"), out, VERSION, "--default", state]);
  return out;
}

async function blockExternal(browser, base) {
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
}

function address(url) {
  const [rest, hash = ""] = url.split("#");
  return [rest, hash.split("&").filter(Boolean).sort()];
}

async function classicKeepsItsAddress(browser, base) {
  const failures = [];
  for (const b of BOOKMARKS.bookmarks) {
    try {
      await open(browser, base + "classic/", b.url);
      const href = await browser.evalOrNull("location.href");
      assert.deepEqual(address(href), address(base + "classic/" + b.url), href);
      assert.deepEqual(browser.errors, []);
    } catch (e) {
      failures.push("classic/" + b.url + ": " + e.message.split("\n")[0]);
    }
  }
  return failures;
}

test("Pages with Classic as the default keeps every bookmark at the root and at classic/", { skip, timeout: 180000 }, async (t) => {
  const { browser, base } = await staticSite(t, deployment(t, "classic"));
  assert.deepEqual(await checkBookmarks(browser, base), []);
  assert.deepEqual(await classicKeepsItsAddress(browser, base), []);
});

test("Pages with the redesign as the default keeps every bookmark, Classic, and the offline demonstration", { skip, timeout: 300000 }, async (t) => {
  const { browser, base } = await staticSite(t, deployment(t, "redesign"));
  assert.deepEqual(await classicKeepsItsAddress(browser, base), []);

  await blockExternal(browser, base);
  for (const b of BOOKMARKS.bookmarks) {
    await browser.go(base + b.url);
    await browser.until("location.href === " + JSON.stringify(base + "site/" + b.url), b.url + " moves to site/");
    assert.deepEqual(await shown(browser, b.url), b.shows, b.url);
    assert.deepEqual(browser.errors, [], b.url);
  }

  await browser.go(base);
  await browser.until("location.pathname.endsWith('/overview/') && document.readyState === 'complete'", "the Overview");
  await browser.go(base + "demonstration/");
  const stops = await browser.until("document.querySelectorAll('#stops button').length", "the stops");
  for (let i = 0; i < stops; i++) {
    const id = await browser.evalOrNull(`(() => { const b = document.querySelectorAll('#stops button')[${i}]; b.click(); return b.dataset.stop; })()`);
    await browser.until(`location.hash === '#stop=${id}' && ${FRAME}?.contentDocument?.readyState === 'complete'`
      + ` && ${FRAME}.contentDocument.querySelector('h1, #event')?.textContent`, "stop " + id);
    assert.deepEqual(browser.errors, [], "stop " + id);
  }
  assert.deepEqual(browser.blocked, []);
});
