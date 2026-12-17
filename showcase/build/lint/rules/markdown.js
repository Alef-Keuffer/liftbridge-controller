"use strict";

// Fails on Markdown syntax left in rendered text: a [link](url), **bold** or `code` outside code,
// closed details included. Site polish, Q4, Q2a
const SCAN = `(() => {
  const syntax = /\\[[^\\]\\n]+\\]\\([^)\\s]+\\)|\\*\\*\\S[^*\\n]*\\*\\*|\`[^\`\\n]+\`/;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT,
    (n) => (n.parentElement.closest("pre, code, script, style, textarea") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
  const found = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.parentElement.textContent.replace(/\\s+/g, " ").trim();
    const match = syntax.exec(n.data) && syntax.exec(text);
    if (match) found.push("Markdown syntax " + JSON.stringify(match[0]) + " in " + JSON.stringify(text));
  }
  return [...new Set(found)];
})()`;

async function check({ browser }) {
  return (await browser.evalOrNull(SCAN)) || ["could not scan the page"];
}

module.exports = { check };
