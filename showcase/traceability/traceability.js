"use strict";

const RUNS = "../site/runs/";
const byId = id => document.getElementById(id);
const el = Page.el;

function hash() {
  return location.hash.slice(1);
}

function setHash(text) {
  history.replaceState(history.state, "", location.pathname + location.search + (text ? "#" + text : ""));
}

function locationLink(inspector, [path, n, level]) {
  const a = el("a", level === "unit" ? "unit" : "", path + ":" + n);
  if (level === "unit") a.title = "unit-level: a tag on a whole package or subprogram";
  return inspector.link(a, path, n);
}

function stepLink(id, [name, file, n], position) {
  const a = el("a", "step", TraceCore.stepLabel(name, file, n));
  a.id = "at-" + id + "." + position;
  a.title = name + ", line " + n + " of " + file;
  a.href = TraceCore.simulationHref(name, file, n);
  a.addEventListener("click", () => setHash(TraceCore.withField(hash(), "at", id + "." + position)));
  return a;
}

function article(inspector, index, id) {
  const { groups, lines, verifiedBy } = TraceCore.evidence(index, id);
  const card = el("article", "trace-id");
  card.id = "id-" + id;
  const head = el("div", "trace-head");
  head.append(el("h2", "", id));
  const side = el("button", "side", "Ada, Java, Rust");
  side.type = "button";
  side.title = id + ": the three implementations side by side";
  side.addEventListener("click", () => inspector.sideBySide(id, side));
  head.append(side, el("span", "tally", lines.length === 1 ? "1 captured line" : lines.length + " captured lines"));
  const where = el("dl");
  for (const { language, kinds } of groups) {
    const row = el("div");
    row.append(el("dt", "", language));
    const dd = el("dd");
    if (!kinds.length) dd.append(el("span", "none", "none"));
    for (const { label, locations } of kinds) {
      const p = el("p");
      if (label !== language) p.append(el("span", "kind", label));
      p.append(...locations.map(l => locationLink(inspector, l)));
      dd.append(p);
    }
    row.append(dd);
    where.append(row);
  }
  const steps = el("div", "steps");
  steps.append(el("h3", "label", "Captured Ada/SPARK lines"));
  if (lines.length) {
    steps.append(...lines.map((line, i) => stepLink(id, line, i)));
  } else {
    const p = el("p", "none", "No captured line exercises " + id);
    if (verifiedBy.length) {
      p.append("; cited by ");
      verifiedBy.forEach(([label, list], i) => {
        p.append((i ? "; " : "") + label + " ", ...list.map(l => locationLink(inspector, l)));
      });
    } else {
      p.append(", and no unit test, proof or TLA+ action cites it");
    }
    steps.append(p);
  }
  card.append(head, where, steps);
  return card;
}

// Site polish, Q10; defect 8
function group(index, label, list) {
  const details = el("details", "trace-group");
  const lines = list.reduce((n, card) => n + (index.lines[card.id.slice("id-".length)] || []).length, 0);
  const summary = el("summary");
  summary.append(el("span", "group-name", label), el("span", "tally",
    (list.length === 1 ? "1 id" : list.length + " ids") + " · " + (lines === 1 ? "1 captured line" : lines + " captured lines")));
  details.append(summary, ...list);
  return details;
}

// Site polish, Q10; defects 6 and 7
function land(target) {
  if (!target) return;
  target.closest("details").open = true;
  const card = target.closest(".trace-id");
  card.scrollIntoView({ block: "start" });
  if (target !== card && target.getBoundingClientRect().bottom > innerHeight) target.scrollIntoView({ block: "end" });
}

function counts(index) {
  byId("counts").replaceChildren(...SourceCore.coverageCounts(index).map(c => {
    const [label, count, rest] = SourceCore.coverageParts(c);
    const li = el("li", "", label);
    li.append(el("b", "", count), rest);
    if (c.reason) li.append(...Page.reason(c.reason));
    return li;
  }));
}

async function main() {
  const target = /^((?:id|at)-[^=&]+)=?$/.exec(hash());
  const [index, summary] = await Promise.all([
    Page.json(RUNS + "ids.json", "The captured index was not found."),
    Page.json(RUNS + "summary.json").catch(error => {
      console.warn("Traceability: no summary.json, so the capture date is unknown", error);
      return null;
    })]);
  const sha = index.base.split("/blob/")[1].replace("/", "");
  const revision = "Capture " + (summary ? summary.date + " · " : "") + sha.slice(0, 7);
  byId("revision").textContent = revision;
  const filter = byId("filter");
  const inspector = SourceInspector.create({
    fetchText: SourceDrawer.fetcher(RUNS + "src/"),
    permalink: (path, n) => index.base + path + "#L" + n,
    revision,
    panes: id => SourceCore.sideBySide(index.ids[id], index.kinds),
    fallbackFocus: () => filter,
  });
  counts(index);
  const ids = SourceCore.traceIds(index);
  const cards = new Map(ids.map(id => [id, article(inspector, index, id)]));
  const groups = SourceCore.verifiesGroups("", ids).map(([label, list]) => group(index, label, list.map(({ id }) => cards.get(id))));
  byId("ids").replaceChildren(...groups);

  function show() {
    const shown = new Set(TraceCore.matching(filter.value.trim(), ids));
    for (const [id, card] of cards) card.hidden = !shown.has(id);
    for (const g of groups) g.hidden = ![...g.querySelectorAll(".trace-id")].some(card => !card.hidden);
    byId("shown").textContent = shown.size === ids.length ? ids.length + " ids"
      : shown.size ? shown.size + " of " + ids.length + " ids" : "No id matches “" + filter.value.trim() + "”";
  }
  function fold() {
    for (const g of groups) g.open = Boolean(filter.value.trim()) && !g.hidden;
  }
  filter.value = TraceCore.field(hash(), "q") || "";
  filter.addEventListener("input", () => {
    setHash(TraceCore.withField(TraceCore.withField(hash(), "at", ""), "q", filter.value.trim()));
    show();
    fold();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) show();
  });
  filter.disabled = false;
  show();
  fold();
  inspector.persist(null, SourceCore.traceKeep(index));
  const measure = () => document.documentElement.style.setProperty("--search-height", filter.parentElement.getBoundingClientRect().height + "px");
  measure();
  new ResizeObserver(measure).observe(filter.parentElement);
  const at = TraceCore.field(hash(), "at");
  const back = at && document.getElementById("at-" + at);
  const opened = document.getElementById("id-" + (TraceCore.field(hash(), "src") || "").split(":")[0]);
  if (opened) opened.closest("details").open = true;
  if (back && !back.closest("[hidden]") && !inspector.isOpen()) {
    back.focus({ preventScroll: true });
    land(back);
  } else if (target) {
    land(document.getElementById(decodeURIComponent(target[1])));
  }
}

main().catch(error => { byId("shown").textContent = error.message; });
