"use strict";

// ADR-0015: every count, state and verdict comes from a TLC capture, model.json for the
// run of the unchanged model and model/*.json for the traces TLC printed. Nothing is rechecked.
const RUNS = "../site/runs/";
const REPO = "https://github.com/Alef-Keuffer/liftbridge-controller";
const MODEL = "model/LiftBridge.tla";
const CONTROLLERS = ["Road", "River", "Span"];
const ENVIRONMENT = ["spanCars", "approachBoats", "channelBoats"];
async function capture(file, json) {
  const response = await fetch(RUNS + file, { cache: "no-cache" });
  if (!response.ok) throw new Error(file + " unavailable");
  return json ? response.json() : response.text();
}

// ADR-0015: the drawing reads only the model's physical variables.
const SPAN = { Down: "down", Raising: "rising", Raised: "raised", Lowering: "lowering" };
const BARRIERS = { Up: "up", Lowering: "moving-down", Raising: "moving-up", Down: "down" };
const occupancy = n => (n > 0 ? "occupied" : "clear");
const picture = s => ({
  span: SPAN[s.hwSpanPos], barriers: BARRIERS[s.hwBarriers],
  roadLight: s.hwRoadLight.toLowerCase(), boatSignal: s.hwBoatSignal.toLowerCase(),
  car: occupancy(s.spanCars), approach: occupancy(s.approachBoats), channel: occupancy(s.channelBoats),
});

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const shortDate = day => new Date(day + "T00:00:00Z").toLocaleDateString("en-GB",
  { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const definedAt = (text, name) => text.split("\n").findIndex(line => line.startsWith(name + " ==")) + 1;

let pinnedCapture = null;
const inspector = SourceInspector.create({
  fetchText: SourceDrawer.fetcher(RUNS + "model/src/"),
  permalink: (path, n) => REPO + "/blob/" + pinnedCapture.sha + "/" + path + "#L" + n,
  revision: () => pinnedCapture.label,
  onPopState: () => window.dispatchEvent(new Event("modelstep")),
  fallbackFocus: () => byId("step"),
});
function sourceLink(text, path, line, from) {
  const a = el("a", "", text);
  a.href = REPO + "/blob/" + from.sha + "/" + path + "#L" + line;
  a.addEventListener("click", () => { pinnedCapture = from; });
  return inspector.link(a, path, line, "c");
}

function about(run) {
  const from = { sha: run.sha, label: "Model run " + run.date + " · " + run.sha.slice(0, 7) };
  const stat = (label, value) => {
    const d = el("div");
    d.append(el("dt", "", label), el("dd", "", value));
    return d;
  };
  byId("stats").append(
    stat("Distinct states", run.distinct.toLocaleString("en-GB")),
    stat("States generated", run.generated.toLocaleString("en-GB")),
    stat("Depth", String(run.depth)),
    stat("Checked on", shortDate(run.date)),
    stat("Verdict", run.passed ? "No error found" : "Error found"));
  for (const [id, list] of [["invariants", run.invariants], ["properties", run.properties]]) {
    byId(id).append(...list.map(item => {
      const li = el("li");
      li.append(sourceLink(item.name, MODEL, item.line, from), " ", el("span", "line", "line " + item.line));
      return li;
    }));
  }
  const tree = el("a", "", "model at " + run.sha.slice(0, 7));
  tree.href = REPO + "/tree/" + run.sha + "/model";
  byId("modelRevision").append("Captured by site/capture_model.py on " + run.date + " with TLC " + run.version +
    " (tla2tools " + run.tla2tools + "), ", tree, ".");
}

function changes(state, before) {
  if (!before) return [];
  const moved = [];
  for (const who of CONTROLLERS) {
    const now = SourceCore.modelRows(who, state, before);
    const then = SourceCore.modelRows(who, before, null);
    now.own.concat(now.hardware).forEach((row, i) => {
      if (row.changed) moved.push(row.name + " " + then.own.concat(then.hardware)[i].value + " → " + row.value);
    });
  }
  for (const name of ENVIRONMENT) {
    if (state[name] !== before[name]) moved.push(name + " " + before[name] + " → " + state[name]);
  }
  return moved;
}

function controllers(state, before) {
  byId("controllers").replaceChildren(...CONTROLLERS.map(who => {
    const box = el("div");
    box.append(el("h3", "", who));
    const { own, hardware } = SourceCore.modelRows(who, state, before);
    for (const [group, rows] of [["controller", own], ["hardware", hardware]]) {
      const dl = el("dl", group);
      for (const row of rows) {
        const term = el("dt", row.changed ? "moved" : "", (row.changed ? "▸ " : "") + row.name);
        dl.append(term, el("dd", row.changed ? "moved" : "", row.value));
      }
      box.append(dl);
    }
    return box;
  }));
}

async function main() {
  const [run, catalog] = await Promise.all([capture("model.json", true), capture("model/index.json", true)]);
  about(run);
  const asked = new URLSearchParams(location.search).get("demo");
  const demo = catalog.demos.find(d => d.demo === asked) || catalog.demos[0];
  const pick = byId("demoPick");
  pick.append(...catalog.demos.map(d => new Option(
    d.demo + (d.kind === "mutant" ? " (mutant)" : " (witness)"), d.demo, d === demo, d === demo)));
  pick.onchange = () => location.assign("?demo=" + encodeURIComponent(pick.value));
  window.addEventListener("pageshow", event => { if (event.persisted) pick.value = demo.demo; });

  const invariantFile = demo.kind === "mutant" ? MODEL : "model/demos/Traps.tla";
  const [trace, invariantSource] = await Promise.all([
    capture("model/" + encodeURIComponent(demo.demo) + ".json", true),
    capture("model/src/" + invariantFile),
  ]);
  const from = { sha: trace.sha, label: "Trace " + trace.sha.slice(0, 7) };
  pinnedCapture = from;
  const tree = el("a", "", trace.sha.slice(0, 7));
  tree.href = REPO + "/tree/" + trace.sha + "/model/demos";
  byId("traceRevision").append("Traces captured by site/tlctrace.py from model/demos at ", tree,
    ". Each step is one action of the model, which has no time.");
  byId("summary").textContent = trace.title;
  const kind = demo.kind === "mutant"
    ? "Mutant model " + trace.module + ": a counterexample to " + trace.invariant
    : "Witness on the unchanged model: TLC breaks the trap " + trace.invariant + " to show a behaviour that can happen";

  const steps = trace.steps;
  const last = steps.length - 1;
  const rows = steps.map((s, i) => {
    const row = el("button", s.file && s.file !== MODEL ? "mutated" : "");
    row.append(el("span", "", String(i)), s.action);
    row.onclick = () => show(i);
    return row;
  });
  byId("steps").replaceChildren(...rows);
  const scrub = byId("scrub");
  scrub.max = String(last);
  let index = 0;

  function show(next) {
    rows[index].removeAttribute("aria-current");
    index = Math.max(0, Math.min(last, next));
    const step = steps[index];
    const before = index ? steps[index - 1].state : null;
    const mutated = step.file && step.file !== MODEL;
    rows[index].setAttribute("aria-current", "step");
    rows[index].scrollIntoView({ block: "nearest" });
    draw(picture(step.state), false);
    controllers(step.state, before);
    byId("kind").textContent = kind + (mutated ? " · Mutated action from " + step.file : "");
    byId("count").textContent = index + " / " + last;
    byId("action").replaceChildren(step.line ? sourceLink(step.action, step.file || MODEL, step.line, from) : step.action);
    const moved = changes(step.state, before);
    byId("changes").textContent = index ? (moved.length ? "Changed: " + moved.join(", ") : "No variable changed") : "Initial state";
    const verdict = byId("verdict");
    verdict.hidden = index !== last;
    verdict.replaceChildren(sourceLink(trace.invariant, invariantFile, definedAt(invariantSource, trace.invariant), from),
      " fails at step " + last);
    scrub.value = String(index);
    byId("back").disabled = index === 0;
    byId("step").disabled = index === last;
    SourceDrawer.writeHash(SourceCore.withStep(location.hash.slice(1), index));
  }

  byId("step").onclick = () => show(index + 1);
  byId("back").onclick = () => show(index - 1);
  byId("reset").onclick = () => show(0);
  scrub.oninput = () => show(Number(scrub.value));
  window.addEventListener("modelstep", () => {
    const target = Math.min(SourceCore.stepOf(location.hash.slice(1)) || 0, last);
    if (target !== index) show(target);
  });
  document.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || inspector.isOpen() ||
      event.target.closest("input, select, textarea")) return;
    const to = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    show(to);
    event.preventDefault();
  });
  byId("reset").disabled = scrub.disabled = false;
  show(Math.min(SourceCore.stepOf(location.hash.slice(1)) || 0, last));
  inspector.persist(null, tab => SourceCore.modelShips(tab.path));
}

main().catch(error => { byId("action").textContent = error.message; });
