"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { SITE, staticSite, skip } = require("../showcase/build/harness.js");

const THREE_COLUMNS = "compare.html?run=s3_give_up_race&log=run8";
const sizes = { phone: [360, 740], tall: [390, 844], laptop: [1366, 768] };

async function comparePage(t, [width, height]) {
  const { browser, base } = await staticSite(t, SITE);
  await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 }, browser.session);
  await browser.go(base + THREE_COLUMNS);
  await browser.until("!document.getElementById('table').hidden && document.querySelectorAll('#head th').length === 4", "three columns");
  return browser;
}

// #488
for (const name of ["phone", "tall"]) {
  test("compare.html is no wider than a " + name + " viewport", { skip }, async (t) => {
    const browser = await comparePage(t, sizes[name]);
    const page = await browser.evalOrNull("document.documentElement.scrollWidth");
    assert.ok(page <= sizes[name][0], "the page is " + page + " px wide in a " + sizes[name][0] + " px viewport");
  });
}

// #503
for (const name of Object.keys(sizes)) {
  test("compare.html keeps the table's header sticky on a " + name + " viewport", { skip }, async (t) => {
    const browser = await comparePage(t, sizes[name]);
    const top = await browser.evalOrNull(`(() => {
      scrollTo(0, document.getElementById('table').offsetTop + 400);
      return document.querySelector('#head th').getBoundingClientRect().top;
    })()`);
    assert.ok(Math.abs(top) < 2, "the header row is at " + top);
  });
}
