"use strict";

const RUNS = "../site/runs/";
const REPO = "https://github.com/Alef-Keuffer/liftbridge-controller";
const SPEC = "SPEC.md";

function once(found, what) {
  if (found.length !== 1) throw new Error(found.length + " places in SPEC.md hold " + what);
  return found[0];
}

// Grader experience, Q11. The id's table row and its header, quoted as written.
function requirement(lines, id) {
  const cells = (i) => lines[i].slice(2, -2).split(" | ");
  const at = once(lines.flatMap((text, i) => (text.startsWith("| " + id + " |") ? [i] : [])), id);
  let head = at;
  while (head > 0 && lines[head - 1].startsWith("|")) head--;
  return { id, line: at + 1, header: cells(head).slice(1), cells: cells(at).slice(1) };
}

// Each Mermaid fence: its opening line, its source and the Figure caption under it.
function figures(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== "```mermaid") continue;
    const end = lines.indexOf("```", i + 1);
    const caption = lines.slice(end + 1).find((text) => text.trim() !== "") || "";
    out.push({ line: i + 1, source: lines.slice(i + 1, end).join("\n"),
      caption: caption.startsWith("**Figure") ? caption : "" });
    i = end;
  }
  return out;
}

function figure(all, name) {
  const holds = name.startsWith("Figure") ? (f) => f.caption.startsWith("**" + name + "**")
    : (f) => f.source.includes("state " + name + "Controller {");
  return once(all.filter(holds), name.startsWith("Figure") ? name : "the " + name + " controller's diagram");
}

// Where tn's arrow is written in the figure's source, with that line.
function transition(lines, fig, tn) {
  const at = SourceCore.transitionOf(fig.source, tn);
  if (!at || at.kind !== "edge") throw new Error(tn + " is no arrow of " + fig.caption.slice(0, 20));
  const own = new RegExp("-->[^:]*: " + tn + "( |$)");
  const body = fig.source.split("\n");
  const i = once(body.flatMap((text, n) => (own.test(text) ? [n] : [])), tn);
  return { tn, edge: at.edge, line: fig.line + 1 + i, text: body[i].trim() };
}

// Backticks as code; a Markdown link as its text; emphasis marks dropped.
function inline(text, into) {
  const plain = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  for (const part of plain.split(/(`[^`]+`)/)) {
    if (part.startsWith("`")) into.append(Page.el("code", "", part.slice(1, -1)));
    else into.append(part.replace(/\*\*?/g, ""));
  }
  return into;
}

async function load() {
  const summary = await Page.json(RUNS + "summary.json", "capture unavailable");
  const text = await SourceDrawer.fetcher(RUNS + "src/")(SPEC);
  const lines = text.split("\n");
  const revision = "Capture " + summary.date + " · " + summary.sha.slice(0, 7);
  const inspector = SourceInspector.create({
    fetchText: SourceDrawer.fetcher(RUNS + "src/"),
    permalink: (path, n) => REPO + "/blob/" + summary.sha + "/" + path + "?plain=1#L" + n,
    revision,
  });
  const cite = (line) => inspector.link(Page.el("a", "cite", SPEC + ":" + line), SPEC, line, "r");

  const source = byId("source");
  source.replaceChildren("Quoted from ", inspector.link(Page.el("a", "", SPEC), SPEC, 1, "r"),
    " as captured · ", Object.assign(Page.el("a", "", revision), { href: REPO + "/commit/" + summary.sha }));

  for (const box of document.querySelectorAll(".cards")) {
    for (const id of box.dataset.ids.split(" ")) {
      const req = requirement(lines, id);
      const card = Page.el("article", "card");
      card.dataset.id = id;
      const head = Page.el("p", "card-head");
      head.append(Page.el("strong", "", id), cite(req.line));
      card.append(head);
      const list = Page.el("dl");
      req.cells.forEach((cell, n) => {
        list.append(Page.el("dt", "", req.header[n]), inline(cell, Page.el("dd")));
      });
      card.append(list);
      box.append(card);
    }
  }

  const all = figures(lines);
  const drawings = [];
  for (const box of document.querySelectorAll("figure[data-figure]")) {
    const fig = figure(all, box.dataset.figure);
    const scroll = Page.el("div", "diagram");
    scroll.tabIndex = 0;
    scroll.setAttribute("role", "region");
    const caption = inline(fig.caption, Page.el("figcaption"));
    caption.append(" ", cite(fig.line));
    scroll.setAttribute("aria-label", /^Figure \d+\. [^:.]+/.exec(caption.textContent)[0] + ", scrollable");
    box.append(scroll, caption);
    drawings.push({ box, scroll, fig });
  }

  for (const list of document.querySelectorAll(".transitions")) {
    const fig = figure(all, list.dataset.figure);
    const drawing = drawings.find((d) => d.box.dataset.figure === list.dataset.figure);
    for (const tn of list.dataset.tn.split(" ")) {
      const t = transition(lines, fig, tn);
      const item = Page.el("li");
      item.dataset.tn = tn;
      const link = cite(t.line);
      item.append(link, Page.el("code", "", t.text));
      const light = (on) => () => {
        drawing.lit = on ? t.edge : null;
        mark(drawing);
      };
      for (const [event, on] of [["focusin", true], ["focusout", false], ["mouseenter", true], ["mouseleave", false]]) {
        item.addEventListener(event, light(on));
      }
      list.append(item);
    }
  }

  await draw(drawings);
  new MutationObserver(() => draw(drawings).catch(failed))
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}

function mark({ scroll, lit }) {
  for (const e of scroll.querySelectorAll("[data-edge]")) e.classList.toggle("lit", e.dataset.edge === String(lit));
}

// Grader experience, Q48. Mermaid takes the page's theme per drawing, not the system's.
let drawn = 0;
async function draw(drawings) {
  const mermaid = await SourceDrawer.mermaid();
  const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "neutral";
  for (const d of drawings) {
    // Mermaid 11 prints a quoted label's \n as written; SPEC.md means a line break.
    const source = d.fig.source.replace(/\\n/g, "<br>");
    const { svg } = await mermaid.render("spec-figure-" + ++drawn, '%%{init: {"theme": "' + theme + '"}}%%\n' + source);
    d.scroll.innerHTML = svg;  // mermaid's own output, securityLevel strict
    const s = d.scroll.querySelector("svg");
    s.setAttribute("role", "img");
    s.setAttribute("aria-label", d.scroll.getAttribute("aria-label").replace(", scrollable", ""));
    s.style.minWidth = Math.min(s.viewBox.baseVal.width, 900) + "px";
    for (const p of s.querySelectorAll("path[id]")) {
      const m = /edge(\d+)$/.exec(p.id);
      if (m) p.dataset.edge = m[1];
    }
    s.querySelectorAll("g.edgeLabels > g.edgeLabel").forEach((g, i) => { g.dataset.edge = String(i); });
    mark(d);
  }
  document.body.dataset.drawn = theme;
}

function failed(error) {
  byId("source").textContent = "Could not quote SPEC.md. " + error.message;
  byId("source").classList.add("failed");
}

const byId = (id) => document.getElementById(id);
load().catch(failed);
