"use strict";

// Implements: S5, D8. Only the captured alignment supplies transition ids.
async function capture(file) {
  const response = await fetch("../site/runs/" + file);
  if (!response.ok) throw new Error(file + " unavailable");
  return response.text();
}

// Implements: T5, T6. Draw the path supplied by SourceCore, including
// choice points such as released. Internal transitions stay in one node.
function diagram(view) {
  const rows = ["Road", "River", "Span"].map(name => {
    const row = document.createElement("div");
    const controller = document.createElement("strong");
    controller.textContent = name;
    const { labels, lit } = view[name];
    row.append(controller);
    row.classList.toggle("transition", labels.length > 0);
    for (const label of labels.length ? labels : [lit]) {
      const path = document.createElement("span");
      path.className = "path";
      const [id, route] = label.split(/: | inside /);
      if (route) {
        const tag = document.createElement("b");
        tag.textContent = id;
        path.append(tag);
      }
      const nodes = (route || lit).split(" → ");
      nodes.forEach((state, index) => {
        if (index) path.append(" → ");
        const node = document.createElement("span");
        node.textContent = state;
        node.className = index === nodes.length - 1 ? "target" : "origin";
        if (label.includes(" inside ")) node.prepend("↻ ");
        path.append(node);
      });
      row.append(path);
    }
    return row;
  });
  byId("diagram").replaceChildren(...rows);
}

function inspect(data, expected, machines, index) {
  const run = data.runs[0];
  const line = run.expected[index - 1].line;
  byId("file").textContent = data.name + ".expected.txt · L" + line + " · " + data.sha.slice(0, 7);
  const mark = document.createElement("mark");
  mark.textContent = expected[line - 1];
  const start = Math.max(0, line - 4);
  const excerpt = expected.slice(start, line + 3).map((text, i) => start + i + 1 === line ? mark : text);
  document.querySelector("dialog pre").replaceChildren(...excerpt.flatMap(row => [row, "\n"]));
  const arrows = Object.values(machines).join("\n").split("\n");
  const transitions = arrows.filter(row => run.ids[index - 1].some(id =>
    id.startsWith("T") && row.trim().split(/\s+/).includes(id)));
  byId("transitions").textContent = transitions.length ? "SPEC.md §3.3\n" + transitions.join("\n") : "";
  byId("source").showModal();
  mark.scrollIntoView({ block: "nearest" });
}

function replay(data, spec, expected) {
  const SPEED = 5;
  const run = data.runs[0];
  const states = Bridge.snapshots(run.lines);
  const machines = SourceCore.stateMachines(spec);
  const views = SourceCore.machineSteps(machines, run.lines, run.ids);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const log = byId("log");
  const seconds = state => (state.ms / 1000).toFixed(3);
  const last = run.lines.length;
  let index = 0;
  let timer;

  byId("revision").textContent = SourceCore.languageName(data.implementation) +
    " · " + data.date + " · " + data.sha.slice(0, 7) + " · Full player ↗";
  byId("speed").textContent = SPEED + "× replay · Long waits shortened";
  const transitions = run.ids.map(ids => ids.filter(id => /^T\d+$/.test(id)).join(" · "));
  const rows = states.slice(1).map((state, i) => {
    const row = document.createElement("button");
    const time = document.createElement("span");
    time.textContent = seconds(state);
    const tag = document.createElement("b");
    tag.textContent = transitions[i];
    row.append(time, state.line, tag);
    row.onclick = () => show(i + 1);
    log.append(row);
    return row;
  });

  function show(next, playing = false) {
    clearTimeout(timer);
    timer = undefined;
    rows[index - 1]?.removeAttribute("aria-current");
    index = next;
    const state = states[index];
    const active = rows[index - 1];
    active?.setAttribute("aria-current", "step");
    log.scrollTop = active ? active.offsetTop - (log.clientHeight - active.offsetHeight) / 2 : 0;
    draw(state, playing && !reduced.matches);
    diagram(views[index]);
    byId("transition").textContent = transitions[index - 1] || "";
    byId("time").textContent = index ? seconds(state) + " s" : "Start";
    byId("event").textContent = state.line || "At rest";
    byId("count").textContent = index + " / " + last;
    byId("inspect").disabled = index === 0;
    byId("back").disabled = index === 0;
    byId("step").disabled = index === last;
    if (playing && index < last) {
      const frame = Bridge.nextFrame(states, index, SPEED);
      timer = setTimeout(() => show(frame.to, true), frame.wait);
    }
    byId("play").textContent = timer ? "Pause" : "Play";
  }

  byId("inspect").onclick = () => {
    show(index);
    inspect(data, expected, machines, index);
  };
  byId("step").onclick = () => show(index + 1);
  byId("back").onclick = () => show(index - 1);
  byId("reset").onclick = () => show(0);
  byId("play").onclick = () => show(index === last ? 0 : index, !timer);
  byId("reset").disabled = byId("play").disabled = false;
  reduced.onchange = () => show(index);
  show(0);
}

Promise.all([capture("s5_car_stays.json"), capture("src/SPEC.md"),
  capture("src/scenarios/s5_car_stays.expected.txt")])
  .then(([json, spec, expected]) => replay(JSON.parse(json), spec, expected.split("\n")))
  .catch(error => { byId("event").textContent = error.message; });
