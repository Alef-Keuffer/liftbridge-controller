"use strict";

const byId = id => document.getElementById(id);
const repo = "https://github.com/Alef-Keuffer/liftbridge-controller";

async function capture(file) {
  const response = await fetch("../site/runs/" + file + ".json");
  if (!response.ok) throw new Error(file + " unavailable");
  return response.json();
}

function showFacts({ sha, date }, indexes) {
  const scenarios = new Set();
  let total = 0;
  const counts = indexes.map(index => {
    let runs = 0;
    for (const scenario of index.scenarios) {
      scenarios.add(scenario.name);
      runs += scenario.runs;
    }
    total += runs;
    return SourceCore.languageName(index.implementation) + " " + runs;
  });
  byId("facts").innerHTML = `
    <div><strong>${indexes.length}</strong> implementations</div>
    <div><strong>${scenarios.size}</strong> distinct scenarios</div>
    <div><strong>${total}</strong> captured runs</div>
    <div><span id="counts"></span><br><a id="revision"></a></div>`;
  byId("counts").textContent = counts.join(" · ");
  byId("revision").href = repo + "/commit/" + sha;
  byId("revision").textContent = "Capture " + date + " / " + sha.slice(0, 7);
}

async function load() {
  const summary = await capture("summary");
  const indexes = await Promise.all(summary.implementations.map(row => capture(row.dir + "index")));
  const s1 = await capture("s1_main");
  if ([s1, ...indexes].some(index => index.sha !== summary.sha || index.date !== summary.date)) {
    throw new Error("Capture revisions differ");
  }
  replay(s1.runs[0].lines);
  showFacts(summary, indexes);
  evidence("capture", summary.sha);
}

load().catch(error => {
  byId("facts").textContent = "Could not load capture. " + error.message;
});

// Implements: D8, J1, J2, S1. Intermediate poses mean motion, never a measured height.
function draw(state, animate) {
  const { span, barriers, roadLight, boatSignal, car, approach, channel } = state;
  const height = { down: 0, rising: 79, lowering: 61, raised: 140 };
  const angle = { up: 0, "moving-down": 40, "moving-up": 50, down: 90 };
  byId("span").classList.toggle("moving", animate && (span === "rising" || span === "lowering"));
  byId("span").setAttribute("transform", "translate(0 -" + height[span] + ")");
  byId("barrier").classList.toggle("moving", animate && barriers.startsWith("moving"));
  byId("barrier").setAttribute("transform", "rotate(" + angle[barriers] + " 151 172)");
  byId("road").setAttribute("fill", "var(--" + roadLight + ")");
  byId("signal").setAttribute("fill", "var(--" + boatSignal + ")");
  const indications = ["Road " + roadLight, "Barrier " + barriers.replace("-", " "),
    "Span " + span, "Boat signal " + boatSignal];
  for (const [id, occupancy, description] of [
    ["car", car, "Car on span"], ["approach", approach, "Boat at approach"],
    ["channel", channel, "Boat in channel"],
  ]) {
    const visible = occupancy === "occupied";
    byId(id).setAttribute("visibility", visible ? "visible" : "hidden");
    if (visible) indications.push(description);
  }
  byId("indications").textContent = indications.join(" · ");
}

function replay(lines) {
  const SPEED = 5;
  byId("speed").textContent = SPEED + "× replay · Long waits shortened";
  const states = Bridge.snapshots(lines);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const slider = document.querySelector("input[type=range]");
  const play = byId("play");
  slider.max = states.length - 1;
  slider.disabled = play.disabled = false;
  let timer;

  function show(index, playing) {
    clearTimeout(timer);
    const state = states[index];
    draw(state, playing);
    slider.value = index;
    byId("step").textContent = index + " / " + slider.max;
    byId("event").textContent = state.line ? (state.ms / 1000).toFixed(3) + " s  " + state.line : "At rest";
    play.textContent = playing ? "Pause" : "Play";
    timer = undefined;
    if (playing) {
      const frame = Bridge.nextFrame(states, index, SPEED);
      timer = setTimeout(() => show(frame.to, true), frame.wait);
    }
  }

  slider.oninput = () => show(slider.valueAsNumber, false);
  play.onclick = () => show(slider.valueAsNumber, timer === undefined);
  reduced.onchange = () => show(slider.valueAsNumber, false);
  show(reduced.matches ? Bridge.stillStep(states) : 0, !reduced.matches);
}

// ADR-0016. The prototype cites the reviewed main revision used for its process text.
function evidence(kind, sha) {
  for (const link of document.querySelectorAll("[data-" + kind + "]")) {
    link.href = repo + "/blob/" + sha + "/" + link.dataset[kind];
  }
}
evidence("process", "f0df2e7b74ff65101dde701c1064a1b792080685");

const theme = byId("theme");
function setTheme(value) {
  document.documentElement.dataset.theme = value;
  theme.textContent = value === "dark" ? "Light mode" : "Dark mode";
}
const system = matchMedia("(prefers-color-scheme: dark)");
const preferred = () => system.matches ? "dark" : "light";
setTheme(localStorage.getItem("overview-theme") || preferred());
system.onchange = () => {
  if (!localStorage.getItem("overview-theme")) setTheme(preferred());
};
theme.onclick = () => {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  localStorage.setItem("overview-theme", document.documentElement.dataset.theme);
};
