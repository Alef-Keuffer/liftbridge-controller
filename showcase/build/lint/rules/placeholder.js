"use strict";

// Fails on a visible loading placeholder, such as "Loading capture…", once the page has loaded.
// Site polish, Q4
const PLACEHOLDERS = `[...document.body.querySelectorAll("*")].flatMap((e) => {
  const own = [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join("").trim();
  if (!/^Loading\\b/.test(own) || !e.checkVisibility()) return [];
  return [JSON.stringify(own) + " in " + e.localName + (e.id ? "#" + e.id : "")];
})`;

async function check({ browser }) {
  return (await browser.evalOrNull(PLACEHOLDERS)) ?? ["the page could not be read"];
}

module.exports = { check };
