"use strict";

// Fails on a table taller than the viewport whose header row does not stay in view, clear of
// every other sticky or fixed box, while the middle of the table is shown. A table is named by
// its caption, else by its first header cell.
// Site polish, Q3, Q4; defects 5 and 9
const SCROLLED = `(async () => {
  const name = (e) => e.localName + (e.id ? "#" + e.id : "") + (e.classList[0] ? "." + e.classList[0] : "");
  const stuck = (e) => ["sticky", "fixed"].includes(getComputedStyle(e).position);
  // A box rounded to whole pixels may meet its neighbour by a fraction of one.
  const meets = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const problems = [];
  const start = scrollY;
  for (const table of (document.querySelector("main") || document.body).querySelectorAll("table")) {
    const whole = table.getBoundingClientRect();
    if (whole.height <= innerHeight || !table.checkVisibility()) continue;
    const cell = table.tHead?.rows[0]?.cells[0];
    const label = '"' + (table.caption || cell || table).textContent.trim().slice(0, 40) + '"';
    if (!cell) {
      problems.push("table " + label + " has no header row");
      continue;
    }
    scrollTo(0, scrollY + whole.top + whole.height / 2 - innerHeight / 2);
    await frame();
    const at = cell.getBoundingClientRect();
    if (at.top < 0 || at.bottom > innerHeight) {
      problems.push("table " + label + ": its header scrolls out of view");
      continue;
    }
    const under = [...document.querySelectorAll("body *")].filter((e) => stuck(e) && !e.contains(cell) && !table.tHead.contains(e)
      && e.getClientRects().length && meets(e.getBoundingClientRect(), at));
    if (under.length) problems.push("table " + label + ": its header meets " + under.map(name).join(", "));
  }
  scrollTo(0, start);
  return problems;
})()`;

async function check({ browser }) {
  return (await browser.evalOrNull(SCROLLED)) || ["the measure of its tables threw"];
}

module.exports = { check };
