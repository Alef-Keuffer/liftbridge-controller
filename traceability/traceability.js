"use strict";

// Implements: D8. Every location, line and count comes from the capture's ids.json;
// the page lists evidence and judges nothing.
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
  byId("ids").replaceChildren(...cards.values());

  function show() {
    const shown = new Set(TraceCore.matching(filter.value, ids));
    for (const [id, card] of cards) card.hidden = !shown.has(id);
    byId("shown").textContent = shown.size === ids.length ? ids.length + " ids"
      : shown.size ? shown.size + " of " + ids.length + " ids" : "No id matches “" + filter.value.trim() + "”";
  }
  filter.value = TraceCore.field(hash(), "q") || "";
  filter.addEventListener("input", () => {
    setHash(TraceCore.withField(TraceCore.withField(hash(), "at", ""), "q", filter.value.trim()));
    show();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) show();
  });
  filter.disabled = false;
  show();
  inspector.persist(null, SourceCore.traceKeep(index));
  const at = TraceCore.field(hash(), "at");
  const back = at && document.getElementById("at-" + at);
  if (back && !back.closest("[hidden]") && !inspector.isOpen()) {
    back.focus({ preventScroll: true });
    back.scrollIntoView({ block: "center" });
  }
}

main().catch(error => { byId("shown").textContent = error.message; });
