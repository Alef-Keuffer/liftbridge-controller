"use strict";

// Implements: D8. Rows, verdicts and bounds come from the capture and tracecheck's
// alignment there (CompareCore); the page decides nothing and rechecks nothing.
const RUNS = "../site/runs/";
const REPO = "https://github.com/Alef-Keuffer/liftbridge-controller";
const byId = id => document.getElementById(id);
const el = Page.el;

async function capture(file, json) {
  const response = await fetch(RUNS + file, { cache: "no-cache" });
  if (!response.ok) throw new Error(file + " unavailable");
  return json ? response.json() : response.text();
}

const simulationHref = (name, file, step, impl) =>
  "../simulation/index.html?" + SourceCore.playerHref(name, file, step, impl).split("?")[1];

const focusOf = hash => {
  const at = /(?:^|&)at=(\w+)\.(\d+)/.exec(hash);
  return at ? { impl: at[1], step: at[2] } : null;
};

function verdictPills(run, alternatives) {
  const problems = (run.tracecheck ? run.tracecheck.problems : []).concat(run.safetycheck);
  return SourceCore.runVerdict(run, alternatives).checks.map(check => {
    const pill = el("span", "verdict " + (check.pass ? "pass" : "fail"), check.short);
    pill.title = [check.long, ...problems].join("\n");
    return pill;
  });
}

function runCard(column, name, onPick) {
  const { impl, data, chosen, why } = column;
  const card = el("article", "run");
  card.dataset.impl = impl.name;
  card.appendChild(el("h2", "", impl.title));
  if (!chosen) {
    card.appendChild(el("p", "why", why));
    return card;
  }
  const files = data.runs.map(r => r.file);
  if (files.length > 1) {
    const label = el("label", "", "Run ");
    const pick = el("select");
    pick.id = "run-" + impl.name;
    for (const file of files) pick.appendChild(new Option(SourceCore.runLabel(name, file), file, false, file === chosen.file));
    pick.onchange = () => onPick(impl.name, pick.value);
    label.appendChild(pick);
    card.appendChild(label);
  }
  card.appendChild(el("p", "file", chosen.file + " · " + SourceCore.runVerdict(chosen, data.alternatives).text));
  const pills = el("p", "verdicts");
  pills.append(...verdictPills(chosen, data.alternatives));
  card.appendChild(pills);
  return card;
}

function logCell(cell, column, name) {
  const td = el("td", "log");
  td.dataset.impl = column.impl.title;
  if (!cell) {
    if (column.chosen) td.appendChild(el("span", "none", "—"));
    return td;
  }
  const a = el("a", "step");
  a.href = simulationHref(name, column.chosen.file, cell.step, column.impl.name);
  a.dataset.impl = column.impl.name;
  a.dataset.step = String(cell.step);
  a.title = "Open " + column.impl.title + " step " + cell.step + " in Simulation";
  a.append(el("span", "t", (cell.ms / 1000).toFixed(3)), el("span", "", cell.text));
  td.appendChild(a);
  const expected = column.chosen.expected[cell.step - 1];
  for (const bound of expected ? expected.bounds : []) {
    td.appendChild(el("small", "bound", SourceCore.boundText(bound) + ": " + SourceCore.seconds(bound.measured) + " ✓"));
  }
  return td;
}

function lineCell(row, columns, name, inspector, idIndex) {
  const th = el("th", "line");
  if (!row.first) return th;
  const open = el("a", "line-open", (row.gap ? "… " : "") + row.line);
  open.setAttribute("aria-label", "Expected line " + row.line + (row.gap ? ", a … gap" : ""));
  inspector.link(open, "scenarios/" + name + ".expected.txt", row.line, "c");
  const said = row.gap ? "A ... gap: any number of log lines" : SourceCore.narration(row.narration);
  if (said) open.title = said;
  th.appendChild(open);
  if (row.label) th.appendChild(el("span", "label-name", row.label));
  const at = row.cells.findIndex(Boolean);
  const ids = at >= 0 ? columns[at].chosen.ids[row.cells[at].step - 1] || [] : [];
  if (ids.length) {
    const chips = el("span", "ids");
    chips.append(...ids.map(id => inspector.idChip(id, idIndex)));
    th.appendChild(chips);
  }
  return th;
}

function draw(name, columns, inspector, idIndex) {
  const chosen = columns.map(c => c.chosen);
  const note = CompareCore.alternativesNote(columns.map((c, i) => ({ title: c.impl.title, run: chosen[i] })));
  byId("alternatives").textContent = note || "";
  byId("alternatives").hidden = !note;
  byId("head").replaceChildren(el("th", "line", "Expected line"), ...columns.map(c => el("th", "", c.impl.title)));
  const { rows, unaligned } = CompareCore.alignRuns(chosen);
  const body = byId("rows");
  body.replaceChildren(...rows.map(row => {
    const tr = el("tr", [row.gap && "gap", row.first && "first", row.differs && "differs"].filter(Boolean).join(" "));
    tr.append(lineCell(row, columns, name, inspector, idIndex), ...row.cells.map((cell, i) => logCell(cell, columns[i], name)));
    return tr;
  }));
  const height = Math.max(...unaligned.map(u => u.length));
  if (height) {
    const tr = el("tr", "unaligned differs");
    const th = el("th", "", "These runs matched no alternative of the expected log; their lines follow unaligned.");
    th.colSpan = columns.length + 1;
    tr.appendChild(th);
    body.appendChild(tr);
    for (let k = 0; k < height; k++) {
      const row = el("tr", "differs");
      row.append(el("th", "line"), ...unaligned.map((u, i) => logCell(u[k] || null, columns[i], name)));
      body.appendChild(row);
    }
  }
  const aligned = rows.filter(r => !r.gap).length;
  const differing = rows.filter(r => r.differs).length;
  byId("differences").textContent = differing + " of " + aligned + " aligned rows differ between the runs" +
    (height ? ", and " + height + " unaligned" : "") + ".";
  byId("message").hidden = true;
  byId("table").hidden = false;
}

function restoreFocus() {
  const at = focusOf(location.hash.slice(1));
  const target = at && document.querySelector('#rows a.step[data-impl="' + at.impl + '"][data-step="' + at.step + '"]');
  if (!target) return;
  target.scrollIntoView({ block: "center" });
  target.focus({ preventScroll: true });
}

function moveBetweenRows(event) {
  if (!["ArrowUp", "ArrowDown"].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
  const cell = event.target.closest("#rows td, #rows th");
  if (!cell) return;
  const column = cell.cellIndex;
  let row = cell.parentElement;
  while ((row = event.key === "ArrowUp" ? row.previousElementSibling : row.nextElementSibling)) {
    const link = row.offsetParent && row.cells[column] && row.cells[column].querySelector("a");
    if (link) {
      event.preventDefault();
      link.focus();
      return;
    }
  }
}

function say(text) {
  byId("message").textContent = text;
  byId("message").hidden = false;
  byId("table").hidden = true;
}

// Implements: D8. Scenario and each language's run come from the address: run= the scenario,
// log= the run of every language (the classic compare page's bookmark), ada=, java= or rust=
// one language's own run.
async function main() {
  const params = new URLSearchParams(location.search);
  const summary = await capture("summary.json", true).catch(error => {
    console.warn("Compare: no summary.json, so each language's folder is the capture's own", error);
    return null;
  });
  const catalog = await capture("index.json", true);
  const names = catalog.scenarios.map(s => s.name);
  const asked = params.get("run");
  const name = SourceCore.runOf(names, asked);
  const pick = byId("scenarioPick");
  pick.append(...names.map(n => new Option(n, n, false, n === name)));
  pick.onchange = () => { location.search = "?run=" + encodeURIComponent(pick.value); };
  if (name === null) {
    pick.prepend(new Option("Pick a scenario", "", true, true));
    document.title = "No such run · Compare implementations";
    return say("No run named “" + asked + "” was captured. Pick a scenario above.");
  }
  const [scenario, idIndex] = await Promise.all([capture("src/scenarios/" + name + ".txt"),
    capture("ids.json", true).catch(error => {
      console.warn("Compare: no ids.json, so id chips cannot link to source", error);
      return null;
    })]);
  const columns = await Promise.all(SourceCore.implementations(summary).map(async impl => {
    if (impl.dir === null) return { impl, data: null, chosen: null, why: "Not in this capture." };
    try {
      const data = await capture(impl.dir + encodeURIComponent(name) + ".json", true);
      const files = data.runs.map(r => r.file);
      const log = params.get(impl.name) || params.get("log");
      return { impl, data, chosen: data.runs[SourceCore.runIndex(files, name, log)], why: "" };
    } catch (error) {
      console.warn("Compare: no " + impl.title + " run of " + name, error);
      return { impl, data: null, chosen: null, why: "No " + impl.title + " run of " + name + " was captured." };
    }
  }));
  const [id, ...words] = scenario.split("\n")[0].replace(/^#\s*/, "").split(":")[0].split(", ");
  const said = words.join(", ") || name;
  byId("title").textContent = id + "  " + said[0].toUpperCase() + said.slice(1);
  document.title = id + " · Compare implementations";
  const captured = (columns.find(c => c.data) || { data: { sha: "", date: "" } }).data;
  const inspector = SourceInspector.create({
    fetchText: SourceDrawer.fetcher(RUNS + "src/"),
    permalink: (path, n) => (idIndex ? idIndex.base : REPO + "/blob/" + captured.sha + "/") + path + "#L" + n,
    revision: "Capture " + captured.date + " · " + captured.sha.slice(0, 7),
    panes: idIndex ? i => SourceCore.sideBySide(idIndex.ids[i], idIndex.kinds) : null,
    fallbackFocus: () => pick,
  });

  function choose(implName, file) {
    const column = columns.find(c => c.impl.name === implName);
    column.chosen = column.data.runs.find(r => r.file === file);
    const query = new URLSearchParams(location.search);
    query.delete("log");
    for (const c of columns) {
      const label = c.chosen && c.data.runs.length > 1 ? SourceCore.runLabel(name, c.chosen.file) : "";
      if (label) query.set(c.impl.name, label); else query.delete(c.impl.name);
    }
    history.replaceState(history.state, "", "?" + query + location.hash);
    render();
    byId("run-" + implName).focus();
  }

  function render() {
    byId("runs").replaceChildren(...columns.map(c => runCard(c, name, choose)));
    draw(name, columns, inspector, idIndex);
  }

  render();
  byId("onlyDiffers").onchange = () => byId("table").classList.toggle("only-differs", byId("onlyDiffers").checked);
  byId("rows").addEventListener("keydown", moveBetweenRows);
  byId("rows").addEventListener("click", event => {
    const a = event.target.closest("a.step");
    if (a) SourceDrawer.writeHash(SourceCore.withFields(location.hash.slice(1), { at: a.dataset.impl + "." + a.dataset.step }));
  });
  inspector.persist(null, tab => (tab.view === "s" ? Boolean(idIndex && idIndex.ids[tab.path]) : !tab.path.includes("..")));
  restoreFocus();
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    pick.value = name;
    render();
    restoreFocus();
  });
}

main().catch(error => say(error.message));
