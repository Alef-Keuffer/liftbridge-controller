"use strict";

const RUNS = "../site/runs/";
const REPO = "https://github.com/Alef-Keuffer/liftbridge-controller";
const SPEC = "SPEC.md";

function onlyPlace(found, what) {
  if (found.length !== 1) throw new Error(found.length + " places in SPEC.md hold " + what);
  return found[0];
}

// Grader experience, Q11
function requirement(lines, id) {
  const cells = (i) => lines[i].slice(2, -2).split(" | ");
  const at = onlyPlace(lines.flatMap((text, i) => (text.startsWith("| " + id + " |") ? [i] : [])), id);
  let header = at;
  while (header > 0 && lines[header - 1].startsWith("|")) header--;
  return { line: at + 1, header: cells(header).slice(1), cells: cells(at).slice(1) };
}

function lockProtocol(lines) {
  const first = onlyPlace(lines.flatMap((text, i) => (text.startsWith("- **At rest**") ? [i] : [])), "the lock protocol");
  const steps = [];
  for (let i = first; /^- \*\*/.test(lines[i]); i++) {
    const [, term, rest] = /^- \*\*(.+?)\*\* (.*)$/.exec(lines[i]);
    steps.push({ line: i + 1, term, rest });
  }
  return steps;
}

function mermaidFences(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== "```mermaid") continue;
    const end = lines.indexOf("```", i + 1);
    const caption = lines.slice(end + 1).find((text) => text.trim() !== "") || "";
    out.push({ line: i + 1, source: lines.slice(i + 1, end).join("\n"),
      caption: /^\*\*Figure \d+\.\*\*/.test(caption) ? caption : "" });
    i = end;
  }
  return out;
}

function figure(fences, name) {
  const holds = name.startsWith("Figure") ? (f) => f.caption.startsWith("**" + name + "**")
    : (f) => f.caption && f.source.includes("state " + name + "Controller {");
  return onlyPlace(fences.filter(holds), name.startsWith("Figure") ? name : "the " + name + " controller's figure");
}

function transitionArrow(fig, tn) {
  const at = SourceCore.transitionOf(fig.source, tn);
  if (!at || at.kind !== "edge") throw new Error(tn + " is no arrow of " + fig.caption.slice(0, 20));
  const own = new RegExp("-->[^:]*: " + tn + "( |$)");
  const body = fig.source.split("\n");
  const i = onlyPlace(body.flatMap((text, n) => (own.test(text) ? [n] : [])), tn);
  return { edge: at.edge, line: fig.line + 1 + i, text: body[i].trim() };
}

function markdownInline(text, into) {
  const plain = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  for (const part of plain.split(/(`[^`]+`)/)) {
    if (part.startsWith("`")) into.append(Page.el("code", "", part.slice(1, -1)));
    else into.append(part.replace(/\*\*?/g, ""));
  }
  return into;
}

async function load() {
  const captured = SourceDrawer.fetcher(RUNS + "src/");
  const summary = await Page.json(RUNS + "summary.json", "capture unavailable");
  const lines = (await captured(SPEC)).split("\n");
  const revision = "Capture " + summary.date + " · " + summary.sha.slice(0, 7);
  const inspector = SourceInspector.create({
    fetchText: captured,
    permalink: (path, n) => REPO + "/blob/" + summary.sha + "/" + path + "?plain=1#L" + n,
    revision,
  });
  const cite = (line) => inspector.link(Page.el("a", "cite", SPEC + ":" + line), SPEC, line, "r");

  byId("source").replaceChildren("Quoted from ", inspector.link(Page.el("a", "", SPEC), SPEC, 1, "r"),
    " as captured · ", Object.assign(Page.el("a", "", revision), { href: REPO + "/commit/" + summary.sha }));

  for (const box of document.querySelectorAll(".cards")) {
    for (const id of box.dataset.ids.split(" ")) {
      const req = requirement(lines, id);
      const card = Page.el("article", "card");
      card.id = card.dataset.id = id;
      const head = Page.el("p", "card-head");
      head.append(Page.el("strong", "", id), cite(req.line));
      const list = Page.el("dl");
      req.cells.forEach((cell, n) => {
        list.append(Page.el("dt", "", req.header[n]), markdownInline(cell, Page.el("dd")));
      });
      card.append(head, list);
      box.append(card);
    }
  }

  byId("protocol").replaceChildren(...lockProtocol(lines).map((step) => {
    const item = Page.el("li");
    item.append(cite(step.line), markdownInline(step.rest, Page.el("p")));
    item.lastChild.prepend(Page.el("strong", "", step.term), " ");
    return item;
  }));

  const fences = mermaidFences(lines);
  const drawings = [];
  for (const box of document.querySelectorAll("figure[data-figure]")) {
    const fig = figure(fences, box.dataset.figure);
    const scroll = Page.el("div", "diagram");
    scroll.tabIndex = 0;
    scroll.setAttribute("role", "region");
    const caption = markdownInline(fig.caption, Page.el("figcaption"));
    caption.append(" ", cite(fig.line));
    const title = /^Figure \d+\. [^:.]+/.exec(caption.textContent)[0];
    scroll.setAttribute("aria-label", title + ", scrollable");
    box.append(scroll, caption);
    drawings.push({ box, scroll, fig, title, lit: null });
  }

  for (const list of document.querySelectorAll(".transitions")) {
    const drawing = drawings.find((d) => d.box.dataset.figure === list.dataset.figure);
    for (const tn of list.dataset.tn.split(" ")) {
      const arrow = transitionArrow(drawing.fig, tn);
      const item = Page.el("li");
      item.dataset.tn = tn;
      item.append(cite(arrow.line), Page.el("code", "", arrow.text));
      const highlight = (edge) => () => {
        drawing.lit = edge;
        mark(drawing);
      };
      item.addEventListener("focusin", highlight(arrow.edge));
      item.addEventListener("mouseenter", highlight(arrow.edge));
      item.addEventListener("focusout", highlight(null));
      item.addEventListener("mouseleave", highlight(null));
      list.append(item);
    }
  }

  if (SourceCore.decodeState(location.hash.slice(1))) inspector.persist(null);
  let redraw = draw(drawings);
  await redraw;
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
  new MutationObserver(() => { redraw = redraw.then(() => draw(drawings)).catch(failed); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}

function mark({ scroll, lit }) {
  for (const e of scroll.querySelectorAll("[data-edge]")) e.classList.toggle("lit", e.dataset.edge === String(lit));
}

// Grader experience, Q48
let renders = 0;
// WCAG 1.4.11: neutral's #999 boundaries reach only 2.63:1 on the light paper (#452).
const INIT = { dark: { theme: "dark" }, neutral: { theme: "neutral", themeVariables: { nodeBorder: "#767676", clusterBorder: "#767676" } } };
async function draw(drawings) {
  const mermaid = await SourceDrawer.mermaid();
  const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "neutral";
  for (const d of drawings) {
    // Mermaid 11 prints a quoted label's \n as written; SPEC.md means a line break.
    const source = titled(d.fig.source.replace(/\\n/g, "<br>"));
    const { svg } = await mermaid.render("spec-figure-" + ++renders, '%%{init: ' + JSON.stringify(INIT[theme]) + '}%%\n' + source);
    d.scroll.innerHTML = svg;  // mermaid's own output, securityLevel strict
    const s = d.scroll.querySelector("svg");
    s.setAttribute("role", "img");
    s.setAttribute("aria-label", d.title);
    s.style.minWidth = Math.min(s.viewBox.baseVal.width, 900) + "px";
    // Mermaid numbers arrows edge0, edge1, … in source order (SourceCore.transitionOf), in every drawing.
    for (const p of s.querySelectorAll("path[id^='edge']")) {
      const m = /^edge(\d+)$/.exec(p.id);
      if (m) { p.dataset.edge = m[1]; p.removeAttribute("id"); }
    }
    s.querySelectorAll("g.edgeLabels > g.edgeLabel").forEach((g, i) => { g.dataset.edge = String(i); });
    mark(d);
  }
  document.body.dataset.drawn = theme;
}

// Mermaid shows a state's first description in place of its name.
function titled(source) {
  const named = new Set();
  return source.replace(/^(\s*)(\w+) : /gm, (line, indent, state) =>
    named.has(state) ? line : (named.add(state), indent + state + " : " + state + "\n" + line));
}

function failed(error) {
  byId("source").textContent = "Could not quote SPEC.md. " + error.message;
  byId("source").classList.add("failed");
}

const byId = (id) => document.getElementById(id);
load().catch(failed);
