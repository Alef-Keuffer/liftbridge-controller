"use strict";

// Implements: D8. Every line, id, expected match and verdict comes from the capture.
const RUNS = "../../site/runs/";
const SCENARIO = "s5_car_stays";
const EXPECTED = "scenarios/" + SCENARIO + ".expected.txt";
const PLAY_MS = 1500;
const SOURCE_IDS = ["T5", "T6", "T14", "D11"];

async function capture(file, json) {
  const response = await fetch(RUNS + file, { cache: "no-cache" });
  if (!response.ok) throw new Error(file + " unavailable");
  return json ? response.json() : response.text();
}

const seconds = ms => (ms / 1000).toFixed(1) + " s";
const timeOf = (run, line) => run.lines.find(([, l]) => l === line)[0];

function preciseSources(idIndex, language) {
  return SOURCE_IDS.flatMap(id => (idIndex.ids[id][language] || [])
    .filter(([, , kind]) => kind === "precise").slice(0, 1).map(([path, line]) => ({ id, path, line })));
}

function languageRow(inspector, idIndex, impl, data) {
  const run = data.runs[0];
  const row = document.createElement("tr");
  const cell = (...nodes) => { const td = document.createElement("td"); td.append(...nodes); row.append(td); return td; };
  const name = document.createElement("a");
  name.textContent = impl.title;
  name.href = "?impl=" + impl.name;
  cell(name);
  cell(seconds(timeOf(run, "In(Road, BarriersDown)")));
  cell(seconds(timeOf(run, "In(Road, SpanClear)")) + " · " + seconds(timeOf(run, "Out(Road, Release)")));
  cell(seconds(timeOf(run, "Out(Span, Motor(Raise))")));
  cell(...preciseSources(idIndex, impl.name).map(({ id, path, line }) => {
    const a = document.createElement("a");
    a.textContent = id + " " + path.split("/").pop() + ":" + line;
    inspector.link(a, path, line, "c");
    return a;
  }));
  cell(...SourceCore.runVerdict(run, data.alternatives).checks.map(check => {
    const pill = document.createElement("span");
    pill.className = "verdict " + (check.pass ? "pass" : "fail");
    pill.textContent = check.short;
    return pill;
  }));
  return row;
}

function explainWait(impl, run) {
  const stay = WaitCore.carStay(run), wait = WaitCore.boatWait(run);
  const paragraphs = [
    "In " + impl.title + "'s capture the car stays on the span " + seconds(stay) + ", from SpanOccupied to SpanClear. " +
      "AS4 assumes a car leaves within CROSSING_TIME = " + seconds(WaitCore.CROSSING_TIME) +
      ", and only under that assumption does P4 bound a boat's wait by BOAT_WAIT_LIMIT = " +
      seconds(WaitCore.BOAT_WAIT_LIMIT) + ".",
    "The boat waits " + seconds(wait) + " from ApproachOccupied to its green. P4 excuses that: " +
      "a car stayed longer than CROSSING_TIME, so no bound on the boat's wait holds (AS4, A1).",
    "P1 still applies, without exception: the span moves only after the road has given it back, " +
      "with the road light red, the barriers confirmed down and the span clear (D11). " +
      "safetycheck checks P1 over each whole log; tracecheck matches each log against the expected log.",
  ];
  byId("why").replaceChildren(byId("whyTitle"), ...paragraphs.map(text => {
    const p = document.createElement("p");
    p.textContent = text;
    return p;
  }));
}

function stepThrough(impl, data, idIndex, expectedLines, inspector) {
  const run = data.runs[0];
  const states = Bridge.snapshots(run.lines);
  const { from, to } = WaitCore.stretch(run);
  const verifies = expectedLines.findIndex(line => line.includes("# Verifies:"));
  const transitions = [];
  run.ids.forEach((ids, i) => { transitions[i] = ids.filter(id => /^T\d+$/.test(id)).join(" · ") || transitions[i - 1] || ""; });
  let index = from;
  let timer;

  function pause() {
    clearTimeout(timer);
    timer = undefined;
    byId("play").textContent = "Play";
  }

  function expectedLink(line, prefix) {
    const a = document.createElement("a");
    a.textContent = prefix + line + ": " + expectedLines[line - 1].trim();
    inspector.link(a, EXPECTED, line, "c");
    return a;
  }

  function show(next, playing = false) {
    pause();
    index = Math.max(from, Math.min(to, next));
    const [ms, line] = run.lines[index];
    const state = states[index + 1];
    draw(state, false);
    byId("time").textContent = seconds(ms);
    byId("transition").textContent = transitions[index];
    byId("event").textContent = line;
    byId("count").textContent = (index - from + 1) + " / " + (to - from + 1);
    byId("note").textContent = WaitCore.NOTES[line] || "";
    byId("p1State").textContent = WaitCore.p1Applies(state)
      ? "The span is " + state.span + ", so P1 applies: every condition must hold."
      : "The span is down, so P1 does not constrain the bridge yet.";
    byId("p1").replaceChildren(...WaitCore.p1Clauses(state).map(({ text, holds }) => {
      const li = document.createElement("li");
      li.className = holds ? "holds" : "fails";
      li.textContent = (holds ? "✓ " : "✗ ") + text;
      return li;
    }));
    const match = run.expected[index];
    byId("expected").replaceChildren(expectedLink(match.line, "expected line "));
    byId("verifies").replaceChildren("The expected log names A1 and D11 among the ids it verifies: ",
      expectedLink(verifies + 1, "line "));
    const ids = [...new Set(run.ids[index].concat("D11", "A1"))];
    byId("ids").replaceChildren(...ids.map(id => inspector.idChip(id, idIndex)));
    byId("full").href = "../../site/" + SourceCore.playerHref(SCENARIO, run.file, index + 1, impl.name);
    byId("back").disabled = index === from;
    byId("step").disabled = index === to;
    SourceDrawer.writeHash(SourceCore.withStep(location.hash.slice(1), index + 1));
    if (playing && index < to) {
      timer = setTimeout(() => show(index + 1, true), PLAY_MS);
      byId("play").textContent = "Pause";
    }
  }

  byId("step").onclick = () => show(index + 1);
  byId("back").onclick = () => show(index - 1);
  byId("reset").onclick = () => show(from);
  byId("play").onclick = () => (timer ? pause() : show(index === to ? from : index, true));
  byId("inspect").onclick = () => {
    pause();
    inspector.open(EXPECTED, run.expected[index].line, "c", byId("inspect"));
  };
  document.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || inspector.isOpen() ||
      event.target.closest("input, select, textarea")) return;
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: from, End: to }[event.key];
    if (target === undefined) return;
    show(target);
    event.preventDefault();
  });
  for (const id of ["reset", "play", "back", "step", "inspect"]) byId(id).disabled = false;
  show((SourceCore.stepOf(location.hash.slice(1)) || from + 1) - 1);
  return { pause, show: step => show(step - 1), step: () => index + 1 };
}

async function main() {
  const summary = await capture("summary.json", true);
  const impls = SourceCore.implementations(summary).filter(i => i.dir !== null);
  const asked = new URLSearchParams(location.search).get("impl");
  const impl = impls.find(i => i.name === SourceCore.implOf(impls.map(i => i.name), asked));
  const implPick = byId("implPick");
  implPick.append(...impls.map(i => new Option(i.title, i.name, i === impl, i === impl)));
  const [captures, idIndex, expected] = await Promise.all([
    Promise.all(impls.map(i => capture(i.dir + SCENARIO + ".json", true))),
    capture("ids.json", true), capture("src/" + EXPECTED)]);
  const data = captures[impls.indexOf(impl)];
  let stepper;
  const inspector = SourceInspector.create({
    fetchText: SourceDrawer.fetcher(RUNS + "src/"),
    permalink: (path, n) => idIndex.base + path + "#L" + n,
    revision: "Capture " + data.date + " · " + data.sha.slice(0, 7),
    panes: id => SourceCore.sideBySide(idIndex.ids[id], idIndex.kinds),
    onOpen: () => stepper.pause(),
    onPopState() {
      const target = SourceCore.stepOf(location.hash.slice(1));
      if (target && target !== stepper.step()) stepper.show(target);
    },
    fallbackFocus: () => byId("inspect"),
  });
  implPick.onchange = () => {
    const to = captures[impls.findIndex(i => i.name === implPick.value)].runs[0];
    location.assign("?impl=" + implPick.value + "#step=" + SourceCore.stepIn(data.runs[0], to, stepper.step()));
  };
  byId("languages").tBodies[0].replaceChildren(...impls.map((i, n) => languageRow(inspector, idIndex, i, captures[n])));
  explainWait(impl, data.runs[0]);
  stepper = stepThrough(impl, data, idIndex, expected.split("\n"), inspector);
  inspector.persist(null, tab => (tab.view === "s" ? Boolean(idIndex.ids[tab.path]) : !tab.path.includes("..")));
}

main().catch(error => { byId("event").textContent = error.message; });
