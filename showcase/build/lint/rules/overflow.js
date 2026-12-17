"use strict";

// Fails on a page wider than its viewport, which scrolls sideways.
// Site polish, Q4
const WIDTHS = "({ page: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth })";

async function check({ browser }) {
  const widths = await browser.evalOrNull(WIDTHS);
  if (!widths) return ["the page could not be read"];
  const { page, viewport } = widths;
  return page > viewport ? ["the page is " + page + " px wide in a " + viewport + " px viewport"] : [];
}

module.exports = { check };
