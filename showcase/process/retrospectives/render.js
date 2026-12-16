"use strict";
// Renders RETROSPECTIVE.md, word for word, into the Retrospectives page (grader experience, Q35, Q42).
// build.py runs it on stdin {page, markdown, agentLog, revision, date}; it prints the page and warns on stderr.

const { Marked } = require("../../build/vendor/marked.min.js");

const GITHUB = "https://github.com/Alef-Keuffer/liftbridge-controller/blob/";
const SECTION = /<section id="accounts">[\s\S]*?<\/section>/;
const QUOTED = /<dd><a data-quote="([^"]+)">([^<]+)<\/a><\/dd>/g;
const PERSONAL = "Personal reflections";
const TEAM = "the team";

/** The students named by the weekly overview's per-student headings. */
const teamOf = (agentLog) => agentLog.split("\n").filter((line) => line.startsWith("### ")).map((line) => line.slice(4).trim());

// GitHub's heading anchors, which the retrospective's own links use.
const slug = (text) => text.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/ /g, "-");
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The accounts section's HTML for markdown at context.revision of context.date: its source, then the
 * shared retrospective and each student of context.team's reflection, each an article under its own
 * heading and author. Throws on a repeated anchor. */
function accounts(markdown, { team, revision, date }) {
  const blob = GITHUB + revision + "/";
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
    const body = marked.parser(part).replace(/href="(?!https?:|#)/g, 'href="' + blob);
    if (!author) return body;
    const byline = body.replace(/<\/h\d>\n/, (end) => `${end}<p class="byline">By ${author}</p>\n`);
    return `<article aria-labelledby="${slug(top.text)}">\n${byline}</article>\n`;
  }).join("");
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  const repeated = ids.find((id, i) => ids.indexOf(id) !== i);
  if (repeated) throw new Error("repeated anchor #" + repeated);
  return `<p class="source"><a href="${blob}RETROSPECTIVE.md">RETROSPECTIVE.md</a> at ${date} / ${revision.slice(0, 7)}</p>\n${html}`;
}

/** The evidence control for claim, the line of markdown at line number n that holds quote:
 * the line with quote marked, the line on GitHub, and the account that holds it on this page. */
function cite(lines, n, quote, claim, { team, revision }) {
  const author = lines.slice(0, n).reverse().map((line) => /^#+ (.*)/.exec(line)?.[1]).find((text) => team.includes(text));
  const account = author ? `<a href="#${slug(author)}">In ${author}’s account</a>`
    : '<a href="#retrospective">In the shared retrospective</a>';
  const line = escape(lines[n - 1].trim()).replace(escape(quote), () => `<mark>${escape(quote)}</mark>`);
  return `<dd><details class="evidence"><summary>${claim} <small>RETROSPECTIVE.md:${n}</small></summary>` +
    `<blockquote><code>RETROSPECTIVE.md:${n}</code> ${line}</blockquote>` +
    `<a href="${GITHUB}${revision}/RETROSPECTIVE.md?plain=1#L${n}">Line ${n} on GitHub ↗</a> · ${account}</details></dd>`;
}

/** page with its accounts section filled from markdown at context.revision, and each summary point
 * written <dd><a data-quote="text">claim</a></dd> replaced by its evidence control. A point whose
 * text is not on exactly one line is left out, and an in-page link with no target kept; warn(message)
 * names each for review. Throws when page has no accounts section. */
function fill(page, markdown, context, warn) {
  if (!SECTION.test(page)) throw new Error('no <section id="accounts"> in the page');
  const short = context.revision.slice(0, 7);
  const lines = markdown.split("\n");
  const filled = page.replace(SECTION, () => `<section id="accounts">\n${accounts(markdown, context)}</section>`)
    .replace(QUOTED, (_, quote, claim) => {
      const held = lines.flatMap((line, i) => (line.includes(quote) ? [i + 1] : []));
      if (held.length === 1) return cite(lines, held[0], quote, claim, context);
      warn(`Review "${quote}": ${held.length} lines of RETROSPECTIVE.md at ${short} hold it; point left out`);
      return "";
    });
  const ids = new Set([...filled.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  const targets = new Set([...filled.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]));
  for (const target of targets) if (!ids.has(target)) warn(`Review #${target}: no such heading at ${short}`);
  return filled;
}

if (require.main === module) {
  let input = "";
  process.stdin.setEncoding("utf8").on("data", (chunk) => { input += chunk; }).on("end", () => {
    const { page, markdown, agentLog, revision, date } = JSON.parse(input);
    process.stdout.write(fill(page, markdown, { team: teamOf(agentLog), revision, date }, (message) => console.error(message)));
  });
}

module.exports = { accounts, fill, teamOf };
