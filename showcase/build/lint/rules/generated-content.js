"use strict";

// Fails on a link whose ::before or ::after adds a letter or a digit to its text; a symbol such as ↗ passes.
// Site polish, Q4, Q9
const ADDED_TO_LINKS = `[...document.links].flatMap((a) => ["::before", "::after"].flatMap((pseudo) => {
  const added = (getComputedStyle(a, pseudo).content.match(/"(?:[^"\\\\]|\\\\.)*"/g) || []).join("");
  if (!/[\\p{L}\\p{N}]/u.test(added)) return [];
  return [a.localName + (a.id ? "#" + a.id : "") + [...a.classList].map((c) => "." + c).join("") + " " + pseudo + " adds " + added];
}))`;

async function check({ browser }) {
  return (await browser.evalOrNull(ADDED_TO_LINKS)) ?? ["the page could not be read"];
}

module.exports = { check };
