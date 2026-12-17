"use strict";

// Fails on a page wider than its viewport, which scrolls sideways.
// Site polish, Q4
const WIDTHS = "({ page: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth })";

async function check({ browser }) {
  const { page, viewport } = await browser.evalOrNull(WIDTHS);
  return page > viewport ? ["the page is " + page + " px wide in a " + viewport + " px viewport"] : [];
}

module.exports = { check };
