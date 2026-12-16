"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");
const { REPO, SITE, BOOKMARKS, Browser, READY, open, shown, checkBookmarks, END, pick, replaysToEnd, assertAtEnd, staticSite, CHROME, skip } = require("./harness.js");

test("the current site", { skip }, async (t) => {
  const { server, browser, base } = await staticSite(t, SITE);

  await t.test("every recorded bookmark shows its selection and evidence", async () => {
    const failures = await checkBookmarks(browser, base);
    if (process.env.RECORD) fs.writeFileSync(path.join(__dirname, "bookmarks.json"), JSON.stringify(BOOKMARKS, null, 1) + "\n");
    assert.deepEqual(failures, []);
  });

  const leave = {
    "a scenario picker": pick("scenarioPick", "(o) => o.value && !o.selected"),
    "an implementation picker": pick("implPick", "(o) => o.value && !o.selected"),
    "a scenario line's link": "(() => { document.querySelector('#rows a[href^=\"player.html\"]').click(); return true; })()",
    "the home link": "(() => { document.querySelector('a.home').click(); return true; })()",
  };
  const BACK = [
    ["player.html?run=s1_main#step=5", "a scenario picker"],
    ["player.html?run=s5_car_stays&impl=java#step=3", "an implementation picker"],
    ["player.html?run=s3_give_up_race&log=run8#step=4", "a scenario picker"],
    ["player.html?run=s1_main#step=5&src=SPEC.md:61:r;ada/src/system/road_controller.adb:92:c&tab=1", "a scenario picker"],
    ["compare.html?run=s3_give_up_race&log=run8", "a scenario picker"],
    ["trace.html#src=T5:1:s&tab=0", "a scenario line's link"],
    ["player.html?model=BrokenBarriers#step=4", "a scenario picker"],
    ["model.html", "the home link"],
  ];
  for (const [url, how] of BACK) {
    await t.test("Back after " + how + " returns to " + url, async () => {
      const recorded = BOOKMARKS.bookmarks.find((b) => b.url === url).shows;
      await open(browser, base, url);
      const there = await browser.evalOrNull("location.href");
      await browser.evalOrNull(leave[how]);
      await browser.until("location.href !== " + JSON.stringify(there) + " && document.readyState === 'complete'", "leaving " + url);
      await browser.evalOrNull("history.back(), true");
      await browser.until("location.href === " + JSON.stringify(there), "Back to " + there);
      assert.deepEqual(await shown(browser, url), recorded);
      assert.deepEqual(browser.errors, []);
    });
  }

  // Verifies: S1
  await t.test("S1 stays at its last line when the TEST.md link loads after End", async (t) => {
    server.requests = [];
    const plan = Promise.withResolvers();
    server.testPlanReady = plan.promise;
    t.after(plan.resolve);
    await open(browser, base, "player.html?run=s1_main");
    await browser.evalOrNull(END);
    plan.resolve();
    await browser.until("document.getElementById('files').textContent.includes('TEST.md row')", "TEST.md link");
    await assertAtEnd(browser, "s1_main.actual.txt");
    assert.deepEqual(server.requests.filter((r) => !r.startsWith("GET ")), []);
  });

  await t.test("S3's run 8, picked, replays alternative 3 and names its run in the address", async () => {
    server.requests = [];
    await open(browser, base, "player.html?run=s3_give_up_race");
    await browser.evalOrNull(pick("runPick", "(o) => o.textContent === 'run8'"));
    assert.match(await browser.until("location.search.includes('log=run8') && location.search"), /run=s3_give_up_race&log=run8/);
    assert.deepEqual((await shown(browser, "player.html")).verdicts, ["pass: tracecheck ✓ 3 of 4", "pass: safetycheck ✓"]);
    await replaysToEnd(browser, "s3_give_up_race.run8.actual.txt");
    assert.deepEqual(server.requests.filter((r) => !r.startsWith("GET ")), []);
  });

  await t.test("the static site has no live run", async () => {
    await browser.go(base + "player.html?run=live");
    assert.equal(await browser.until("document.getElementById('title').textContent === 'Could not load the run' && 'shown'"), "shown");
  });
});

test("a broken route fails the bookmark check", { skip }, async (t) => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-site-"));
  t.after(() => fs.rmSync(copy, { recursive: true, force: true }));
  fs.cpSync(SITE, copy, { recursive: true });
  fs.rmSync(path.join(copy, "compare.html"));
  const player = path.join(copy, "player.html");
  fs.writeFileSync(player, fs.readFileSync(player, "utf8").replace('params.get("log")', "null"));
  const { browser, base } = await staticSite(t, copy);

  const failures = await checkBookmarks(browser, base);
  assert.deepEqual(failures.map((f) => f.split(": ")[0]),
    ["player.html?run=s3_give_up_race&log=run8#step=4", "compare.html?run=s3_give_up_race&log=run8"]);
});

const BRIDGE = process.env.BRIDGE || path.join(REPO, "ada", "bin", "bridge_main");

const UNLISTED_SCENARIO = "boat 1 at 0\ncar 1 at 2000\n";

const LIVE_WAIT_MS = 120000;

const LIVE_SETUP_MS = 30000;

function serveLive() {
  const code = "import sys, serve\ns = serve.make_server(0, sys.argv[1])\nprint(s.server_address[1], flush=True)\ns.serve_forever()";
  const proc = spawn("python3", ["-c", code, BRIDGE], { cwd: SITE, stdio: ["ignore", "pipe", "inherit"] });
  return new Promise((resolve, reject) => {
    let out = "";
    proc.stdout.on("data", (d) => {
      out += d;
      if (out.includes("\n")) resolve({ proc, port: Number(out.split("\n")[0]) });
    });
    proc.once("exit", (c) => reject(new Error("serve.py exited with " + c)));
  });
}

const liveSkip = skip || (fs.existsSync(BRIDGE) ? false : "no " + BRIDGE + ": run `alr build` in ada/ to smoke-test live mode");

// Verifies: D8, D10
test("the live form plays an ad-hoc scenario with its safetycheck verdict only", { skip: liveSkip, timeout: LIVE_WAIT_MS + LIVE_SETUP_MS }, async (t) => {
  const live = await serveLive();
  t.after(() => live.proc.kill());
  const browser = await Browser.launch(CHROME);
  t.after(() => browser.close());
  assert.equal(execFileSync("python3", ["-c", "import serve; print(serve.LOOPBACK_ONLY_HOST)"], { cwd: SITE }).toString().trim(), "127.0.0.1");

  const base = "http://127.0.0.1:" + live.port + "/";
  await browser.go(base + "live");
  await browser.until("document.getElementById('scenario')", "the live form");
  await browser.evalOrNull("document.getElementById('scenario').value = " + JSON.stringify(UNLISTED_SCENARIO) + "; document.querySelector('form button').click(), true");
  await browser.until("location.href === " + JSON.stringify(base + "player.html?run=live") + " && " + READY.player, "the live run", LIVE_WAIT_MS);

  const got = await shown(browser, "player.html?run=live");
  assert.equal(got.scenario, "live");
  assert.deepEqual(got.verdicts, ["pass: safetycheck ✓"]);
  assert.equal(await browser.evalOrNull("document.getElementById('files').hidden && document.getElementById('compareLink').hidden"), true);
  assert.equal(await browser.evalOrNull("/expected line/.test(document.getElementById('log').textContent)"), false);
  const steps = await browser.evalOrNull("document.querySelectorAll('#log [data-i]').length");
  for (let i = 1; i < steps; i++) {
    await browser.evalOrNull("document.getElementById('next').click(), true");
    assert.equal(await browser.evalOrNull("document.querySelectorAll('#idChips > *').length"), 0, "ids at step " + i);
  }
  assert.deepEqual(browser.errors, []);
});
