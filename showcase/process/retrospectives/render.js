"use strict";
// Copies RETROSPECTIVE.md, word for word, into this page's accounts section (grader experience, Q35, Q42).
// Usage: node showcase/process/retrospectives/render.js

const fs = require("node:fs");
const path = require("node:path");
const { Marked } = require("../../build/vendor/marked.min.js");

const REPO = path.resolve(__dirname, "../../..");
const PAGE = path.join(__dirname, "index.html");
const BLOB = "https://github.com/Alef-Keuffer/liftbridge-controller/blob/main/";
const SECTION = /<section id="accounts">[\s\S]*?<\/section>/;
const QUOTED = /<a data-quote="([^"]+)">([^<]+)<\/a>|<details class="evidence" data-quote="([^"]+)"><summary>([^<]+) <small>[\s\S]*?<\/details>/g;
const PERSONAL = "Personal reflections";
const TEAM = "the team";

const team = fs.readFileSync(path.join(REPO, "AGENT_LOG.md"), "utf8")
  .split("\n").filter((line) => line.startsWith("### ")).map((line) => line.slice(4).trim());

// GitHub's heading anchors, which the retrospective's own links use.
const slug = (text) => text.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/ /g, "-");

/** The accounts section's HTML for markdown: the shared retrospective, then each student's
 * reflection, each an article under its own heading and author. Throws on a repeated anchor. */
function accounts(markdown) {
  let headingOffset = 0;
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth, text }) {
        return `<h${depth + headingOffset} id="${slug(text)}">${this.parser.parseInline(tokens)}</h${depth + headingOffset}>\n`;
      },
    },
  });
  const tokens = marked.lexer(markdown);
  const groups = [{ author: TEAM, tokens: [] }];
  for (const token of tokens) {
    if (token.type === "heading" && token.text === PERSONAL) groups.push({ tokens: [] });
    else if (token.type === "heading" && team.includes(token.text)) groups.push({ author: token.text, tokens: [] });
    groups.at(-1).tokens.push(token);
  }
  const html = groups.map(({ author, tokens: part }) => {
    const top = part[0];
    headingOffset = (author === TEAM || !author ? 2 : 3) - top.depth;
    part.links = tokens.links;
    const body = marked.parser(part).replace(/href="(?!https?:|#)/g, 'href="' + BLOB);
    if (!author) return body;
    const byline = body.replace(/<\/h\d>\n/, (end) => `${end}<p class="byline">By ${author}</p>\n`);
    return `<article aria-labelledby="${slug(top.text)}">\n${byline}</article>\n`;
  }).join("");
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  const repeated = ids.find((id, i) => ids.indexOf(id) !== i);
  if (repeated) throw new Error("repeated anchor #" + repeated);
  return html;
}

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The evidence control for claim: the one line of markdown holding quote, marked, with its line
 * on GitHub and the account it belongs to on this page. Throws unless exactly one line holds quote. */
function cite(markdown, quote, claim) {
  const lines = markdown.split("\n");
  const held = lines.flatMap((line, i) => (line.includes(quote) ? [i] : []));
  if (held.length !== 1) throw new Error(`${held.length} lines of RETROSPECTIVE.md hold "${quote}"`);
  const n = held[0] + 1;
  const author = lines.slice(0, n).reverse().map((line) => /^#+ (.*)/.exec(line)?.[1]).find((text) => team.includes(text));
  const account = author ? `<a href="#${slug(author)}">In ${author}’s account</a>`
    : '<a href="#retrospective">In the shared retrospective</a>';
  const line = escape(lines[n - 1].trim()).replace(escape(quote), () => `<mark>${escape(quote)}</mark>`);
  return `<details class="evidence" data-quote="${quote}"><summary>${claim} <small>RETROSPECTIVE.md:${n}</small></summary>` +
    `<blockquote><code>RETROSPECTIVE.md:${n}</code> ${line}</blockquote>` +
    `<a href="${BLOB}RETROSPECTIVE.md?plain=1#L${n}">Line ${n} on GitHub ↗</a> · ${account}</details>`;
}

/** page with its accounts section replaced by the accounts of markdown, and each claim written
 * <a data-quote="text">claim</a> replaced by its evidence control. Throws when page has no accounts section. */
function fill(page, markdown) {
  if (!SECTION.test(page)) throw new Error('no <section id="accounts"> in the page');
  return page.replace(SECTION, () => `<section id="accounts">\n${accounts(markdown)}</section>`)
    .replace(QUOTED, (_, quote, claim, cited, summary) => cite(markdown, quote || cited, claim || summary));
}

if (require.main === module) {
  const markdown = fs.readFileSync(path.join(REPO, "RETROSPECTIVE.md"), "utf8");
  fs.writeFileSync(PAGE, fill(fs.readFileSync(PAGE, "utf8"), markdown));
}

module.exports = { accounts, fill };
