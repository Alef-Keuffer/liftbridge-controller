"use strict";

const repo = "https://github.com/Alef-Keuffer/liftbridge-controller";

async function capture(file) {
  const response = await fetch("../site/runs/" + file + ".json");
  if (!response.ok) throw new Error(file + " unavailable");
  return response.json();
}

function showFacts({ sha, date, implementations }, indexes) {
  // Implements: D10. The capture counts passing scenarios, including all their runs.
  for (const { name, scenarios } of implementations) {
    const row = byId("results").insertRow();
    const language = document.createElement("th");
    language.scope = "row";
    language.textContent = SourceCore.languageName(name);
    row.append(language);
    for (const check of ["tracecheck", "safetycheck"]) {
      row.insertCell().textContent = scenarios[check] + "/" + scenarios.total;
    }
  }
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
  const s1 = await Promise.all(summary.implementations.map(row => capture(row.dir + "s1_main")));
  if ([...s1, ...indexes].some(index => index.sha !== summary.sha || index.date !== summary.date)) {
    throw new Error("Capture revisions differ");
  }
  showFacts(summary, indexes);
  choose(summary.implementations, s1);
  evidence("capture", summary.sha);
}

load().catch(error => {
  byId("facts").textContent = "Could not load capture. " + error.message;
});

// Grader experience, Q38.
function choose(implementations, runs) {
  const buttons = implementations.map(({ name }, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = SourceCore.languageName(name);
    button.onclick = () => select(index);
    return button;
  });
  byId("implementations").replaceChildren(...buttons);
  function select(chosen) {
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", index === chosen));
    byId("replay").href = "../site/" + SourceCore.playerHref("s1_main", null, null, implementations[chosen].name);
    replay(runs[chosen].runs[0].lines);
  }
  select(implementations.findIndex(({ name }) => name === "ada"));
}

let timer;
function replay(lines) {
  const SPEED = 5;
  byId("speed").textContent = SPEED + "× replay · Long waits shortened";
  const states = Bridge.snapshots(lines);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const slider = document.querySelector("input[type=range]");
  const play = byId("play");
  slider.max = states.length - 1;
  slider.disabled = play.disabled = false;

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
  // The generated report replaces each cited link with its excerpt (showcase/build/offline.py).
  for (const link of document.querySelectorAll("a[data-" + kind + "]")) {
    link.href = repo + "/blob/" + sha + "/" + link.dataset[kind];
  }
}
evidence("process", document.querySelector("[data-revision]").dataset.revision);
