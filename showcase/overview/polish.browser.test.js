"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, SITE, staticSite, skip } = require("../build/harness.js");

const PAGES = ["overview/index.html", "about/", "specification/index.html", "process/metrics/",
  "process/corrections/", "traceability/", "site/player.html?run=s1_main"];
const LAPTOP = { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 1, mobile: true };

let built;
function offlineBuild() {
  if (!built) {
    built = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-polish-"));
    process.on("exit", () => fs.rmSync(built, { recursive: true, force: true }));
    execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), built]);
  }
  return built;
}

async function offlineSite(t, size = LAPTOP) {
  const site = await staticSite(t, offlineBuild());
  await site.browser.send("Emulation.setDeviceMetricsOverride", size, site.browser.session);
  return site;
}

const loaded = (browser) => browser.until("document.readyState === 'complete'", "the page to load");

// Site polish, Q3
test("A report table's header stays under the navigation and a linked row lands below it", { skip }, async (t) => {
  const { browser, base } = await offlineSite(t);
  await browser.go(base + "process/metrics/");
  await browser.until("document.querySelectorAll('#agent-log tbody tr').length > 10", "the Metrics tables");
  const header = await browser.evalOrNull("document.querySelector('header').getBoundingClientRect().bottom");
  await browser.evalOrNull("document.querySelector('#agent-log tbody tr:nth-child(10)').scrollIntoView(), true");
  const th = await browser.evalOrNull("document.querySelector('#agent-log thead th').getBoundingClientRect().top");
  assert.ok(Math.abs(th - header) < 2, "the header row at " + th + ", the navigation ending at " + header);

  await browser.evalOrNull("scrollTo(0, 0); document.querySelector('#agent-log tbody tr:nth-child(12)').id = 'row-12';" +
    " location.hash = 'row-12'; true");
  const [row, head] = await browser.evalOrNull("[document.getElementById('row-12').getBoundingClientRect().top," +
    " document.querySelector('#agent-log thead th').getBoundingClientRect().bottom]");
  assert.ok(row >= head - 1, "the row at " + row + ", the table header ending at " + head);
});

test("A wide table scrolls in its own container, not the page", { skip }, async (t) => {
  const { browser, base } = await offlineSite(t, PHONE);
  await browser.go(base + "about/");
  await loaded(browser);
  const overflow = await browser.evalOrNull(`(() => {
    const box = document.createElement('div');
    box.className = 'table-scroll';
    box.innerHTML = '<table><tr><td style="min-width: 60rem">wide</td></tr></table>';
    document.querySelector('main').append(box);
    return [document.documentElement.scrollWidth <= 390, box.scrollWidth > box.clientWidth];
  })()`);
  assert.deepEqual(overflow, [true, true]);
});

// Site polish, Q9
test("External links carry ↗ instead of text, and the navigation is relative and fits one line", { skip }, async (t) => {
  assert.doesNotMatch(fs.readFileSync(path.join(REPO, "showcase/build/offline.css"), "utf8"), /requires internet/);
  const { browser, base } = await offlineSite(t);
  for (const page of PAGES) {
    await browser.go(base + page);
    await loaded(browser);
    const marks = await browser.evalOrNull(`[...document.querySelectorAll('a[href]:not(.local-capture)')].map(a =>
      [a.getAttribute('href'), getComputedStyle(a, '::after').content])`);
    for (const [href, content] of marks) {
      assert.doesNotMatch(content, /internet/, page + " " + href);
      if (/^https?:/.test(href)) assert.match(content, /↗/, page + " " + href);
    }
    const nav = await browser.evalOrNull("[...document.querySelectorAll('header nav a, header .brand')].map(a => a.getAttribute('href'))");
    for (const href of nav || []) assert.doesNotMatch(href, /^[a-z]+:/, page + " navigation " + href);
    if (nav?.length) {
      assert.equal(await browser.evalOrNull("new URL(document.querySelector('header .brand').href).pathname"),
        new URL(base).pathname + "overview/index.html", page + " logo");
    }
  }
  await browser.go(base + "specification/index.html");
  await loaded(browser);
  const [height, line] = await browser.evalOrNull("(n => [n.offsetHeight, parseFloat(getComputedStyle(n).lineHeight)])(document.querySelector('header nav'))");
  assert.ok(height < 2 * line, "the navigation is " + height + " px tall");
  await browser.go(base + "about/");
  await loaded(browser);
  assert.match(await browser.evalOrNull("document.querySelector('main').textContent"), /marked ↗ need an internet connection/);
});

test("No page requests a missing favicon", { skip }, async (t) => {
  const { server, browser, base } = await offlineSite(t);
  for (const page of PAGES) {
    await browser.go(base + page);
    await loaded(browser);
  }
  await browser.go("about:blank");
  assert.deepEqual(server.requests.filter((r) => r.endsWith("/favicon.ico")), []);
  assert.ok(server.requests.includes("GET /liftbridge-controller/favicon.svg"), "the favicon requested");
  assert.ok(fs.existsSync(path.join(offlineBuild(), "favicon.svg")), "the favicon built");
});

test("Specification's diagrams name every state that has internal transitions", { skip }, async (t) => {
  const { browser, base } = await offlineSite(t);
  await browser.go(base + "specification/index.html");
  await browser.until("document.body.dataset.drawn", "four diagrams");
  const states = await browser.evalOrNull(`Object.fromEntries([...document.querySelectorAll('figure g.node[id^="state-"]')]
    .map(g => [g.id.replace(/^state-|-\\d+$/g, ''), g.textContent]))`);
  for (const name of ["Open", "Closing", "Closed", "Reopening", "MinOpen", "Idle", "Waiting", "Passing", "RiverHolds", "Lowering"]) {
    assert.ok(states[name]?.startsWith(name), name + " shows " + states[name]);
  }
  assert.match(states.Open, /T1 SpanOccupied/);
});

test("Specification's cards carry their ids, and a link to one lands on it", { skip }, async (t) => {
  const { browser, base } = await offlineSite(t);
  await browser.go(base + "specification/index.html#D20");
  await browser.until("document.querySelectorAll('.card').length > 0", "the cards");
  const cards = await browser.evalOrNull("[...document.querySelectorAll('.card')].map(c => [c.id, c.dataset.id])");
  for (const [id, dataId] of cards) assert.equal(id, dataId);
  await browser.until("scrollY > 0 && (r => r.top >= document.querySelector('header').getBoundingClientRect().bottom && r.bottom <= innerHeight)" +
    "(document.getElementById('D20').getBoundingClientRect())", "D20 in view");
});

test("The inspector opens a Markdown file's rendered view at a linked line", { skip }, async (t) => {
  const line = fs.readFileSync(path.join(SITE, "runs/src/TEST.md"), "utf8").split("\n").findLastIndex((l) => l.startsWith("| ")) + 1;
  const { browser, base } = await offlineSite(t);
  await browser.go(base + "specification/index.html#src=TEST.md:" + line + ":r");
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-md .src-on')", "TEST.md rendered at line " + line);
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), "TEST.md:" + line);
  const [top, bottom, bodyTop, bodyBottom] = await browser.evalOrNull(`(() => {
    const on = document.querySelector('.src-md .src-row') || document.querySelector('.src-md .src-on');
    const r = on.getBoundingClientRect(), b = on.closest('.src-body').getBoundingClientRect();
    return [r.top, r.bottom, b.top, b.bottom]; })()`);
  assert.ok(top >= bodyTop && top < bodyBottom, "line " + line + " at " + top + "-" + bottom + " in " + bodyTop + "-" + bodyBottom);
});
