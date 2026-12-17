"use strict";

// Implements: D8. Every line, id, expected match and verdict comes from the
// capture; the page decides nothing and rechecks nothing.
const RUNS = "../site/runs/";
const REPO = "https://github.com/Alef-Keuffer/liftbridge-controller";
const DEFAULT_RUN = "s5_car_stays";
async function capture(file, json) {
  const response = await fetch(RUNS + file, { cache: "no-cache" });
  if (!response.ok) throw new Error(file + " unavailable");
  return json ? response.json() : response.text();
}

// This page's address for a selection, in the player's bookmark form (Grader experience, Q50).
const address = (name, file, step, impl) => "?" + SourceCore.playerHref(name, file, step, impl).split("?")[1];

const option = (value, text, selected) => new Option(text, value, selected, selected);

// Implements: T5, T6. Draw the path supplied by SourceCore, including
// choice points such as released. Internal transitions stay in one node.
// Each controller's running timer comes from its StartTimer and StopTimer lines only.
function diagram(view, timers) {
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
    const timer = timers[name];
    if (timer) {
      const small = document.createElement("small");
      small.className = "timer";
      small.textContent = "timer " + timer.length + " ms: " + (timer.ended || timer.left + " ms left");
      row.append(small);
    }
    return row;
  });
  byId("diagram").replaceChildren(...rows);
}

// The expected line a log line matched, as tracecheck aligned it at capture.
function matchText(e) {
  if (!e) return "";
  const parts = ["expected line " + e.line + (e.gap ? " (in a … gap)" : "")];
  if (e.label) parts.push(e.label);
  for (const b of e.bounds) parts.push(SourceCore.boundText(b) + ": " + SourceCore.seconds(b.measured) + " ✓");
  return parts.join(" · ");
}

function replay(impl, data, run, spec, idIndex, start) {
  const states = Bridge.snapshots(run.lines);
  const timers = SourceCore.runningTimers(run.lines);
  const machines = SourceCore.stateMachines(spec);
  const views = SourceCore.machineSteps(machines, run.lines, run.ids);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const log = byId("log");
  const scrub = byId("scrub");
  const seconds = state => (state.ms / 1000).toFixed(3);
  const last = run.lines.length;
  let index = 0;
  let timer;

  function pause() {
    if (!timer) return;
    clearTimeout(timer);
    timer = undefined;
    byId("play").textContent = "Play";
    byId("skip").textContent = "Long waits shortened";
    draw(states[index], false);
  }

  const permalink = (path, n) => (idIndex ? idIndex.base : REPO + "/blob/" + data.sha + "/") + path + "#L" + n;
  const inspector = SourceInspector.create({
    fetchText: SourceDrawer.fetcher(RUNS + "src/"),
    permalink,
    revision: "Capture " + data.date + " · " + data.sha.slice(0, 7),
    panes: idIndex ? (id) => SourceCore.sideBySide(idIndex.ids[id], idIndex.kinds) : null,
    trace: id => {
      const at = impl.name === "ada" && idIndex ? (idIndex.lines[id] || [])
        .findIndex(([name, file, n]) => name === data.name && file === run.file && n === index) : -1;
      return "../traceability/index.html#q=" + id + (at >= 0 ? "&at=" + id + "." + at : "");
    },
    onOpen: pause,
    onPopState() {
      const target = Math.min(SourceCore.stepOf(location.hash.slice(1)) || 0, last);
      if (target !== index) show(target);
    },
    fallbackFocus: () => (byId("inspect").ariaDisabled === "true" ? byId("step") : byId("inspect")),
  });

  const checks = SourceCore.runVerdict(run, data.alternatives).checks;
  const problems = (run.tracecheck ? run.tracecheck.problems : []).concat(run.safetycheck);
  byId("verdicts").replaceChildren(...checks.map(check => {
    const pill = document.createElement("span");
    pill.className = "verdict " + (check.pass ? "pass" : "fail");
    pill.textContent = check.short;
    pill.title = [check.long, ...problems].join("\n");
    return pill;
  }));
  const transitions = run.ids.map(ids => ids.filter(id => /^T\d+$/.test(id)).join(" · "));
  log.replaceChildren(...states.slice(1).map((state, i) => {
    const row = document.createElement("button");
    const time = document.createElement("span");
    time.textContent = seconds(state);
    const tag = document.createElement("b");
    tag.textContent = transitions[i];
    row.append(time, state.line, tag);
    row.onclick = () => show(i + 1);
    return row;
  }));
  const rows = [...log.children];
  scrub.max = String(last);

  function show(next, playing = false) {
    clearTimeout(timer);
    timer = undefined;
    rows[index - 1]?.removeAttribute("aria-current");
    index = Math.max(0, Math.min(last, next));
    const state = states[index];
    const active = rows[index - 1];
    active?.setAttribute("aria-current", "step");
    log.scrollTop = active ? active.offsetTop - (log.clientHeight - active.offsetHeight) / 2 : 0;
    draw(state, playing && !reduced.matches);
    diagram(views[index], timers[index]);
    byId("transition").textContent = transitions[index - 1] || "";
    byId("time").textContent = index ? seconds(state) + " s" : "Start";
    byId("event").textContent = state.line || "At rest";
    byId("count").textContent = index + " / " + last;
    const lineIds = run.ids[index - 1] || [];
    byId("ids").replaceChildren(...lineIds.map(id => inspector.idChip(id, idIndex)));
    const exp = run.expected[index - 1];
    if (exp) {
      const a = document.createElement("a");
      a.textContent = matchText(exp);
      inspector.link(a, "scenarios/" + data.name + ".expected.txt", exp.line, "c");
      byId("expected").replaceChildren(a);
    } else {
      byId("expected").replaceChildren();
    }
    byId("revision").href = "../site/" + SourceCore.playerHref(data.name, run.file, index || null, impl.name);
    scrub.value = String(index);
    byId("inspect").ariaDisabled = String(!exp);
    byId("inspect-why").hidden = Boolean(exp);
    if (exp) byId("inspect").removeAttribute("aria-describedby");
    else byId("inspect").setAttribute("aria-describedby", "inspect-why");
    byId("back").disabled = index === 0;
    byId("step").disabled = index === last;
    SourceDrawer.writeHash(SourceCore.withStep(location.hash.slice(1), index));
    let skip = "Long waits shortened";
    if (playing && index < last) {
      const frame = Bridge.nextFrame(states, index, Number(byId("speed").value));
      if (frame.label) skip = "Waiting " + frame.label + " shortened";
      timer = setTimeout(() => show(frame.to, true), frame.wait);
    }
    byId("skip").textContent = skip;
    byId("play").textContent = timer ? "Pause" : "Play";
  }

  byId("inspect").onclick = () => {
    const exp = run.expected[index - 1];
    if (!exp) return;
    show(index);
    inspector.open("scenarios/" + data.name + ".expected.txt", exp.line, "c", byId("inspect"));
  };
  byId("step").onclick = () => show(index + 1);
  byId("back").onclick = () => show(index - 1);
  byId("reset").onclick = () => show(0);
  const toggle = () => show(index === last ? 0 : index, !timer);
  byId("play").onclick = toggle;
  byId("speed").onchange = () => { if (timer) show(index, true); };
  scrub.oninput = () => show(Number(scrub.value));
  // Keys: ← → step, Home and End, space plays or pauses. A focused field keeps its own keys.
  document.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || inspector.isOpen() ||
      event.target.closest("input, select, textarea")) return;
    const to = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last }[event.key];
    if (to !== undefined) show(to);
    else if (event.key === " " && !event.repeat && !event.target.closest("button, a, summary")) toggle();
    else return;
    event.preventDefault();
  });
  byId("reset").disabled = byId("play").disabled = scrub.disabled = false;
  reduced.onchange = () => show(index);
  show(start);
  inspector.persist(null, tab => (tab.view === "s" ? Boolean(idIndex && idIndex.ids[tab.path]) : !tab.path.includes("..")));
}

// Nothing to replay: say why, and leave every control disabled.
function missing(title, text) {
  document.querySelector("h1").textContent = title;
  byId("event").textContent = text;
}

// Implements: D8. Scenario, implementation and run come from the address, as the
// player's bookmarks name them; a pick moves to the matching event of the other run.
async function main() {
  const params = new URLSearchParams(location.search);
  const start = SourceCore.stepOf(location.hash.slice(1)) || 0;
  const summary = await capture("summary.json", true).catch(error => {
    console.warn("Simulation: no summary.json, so each language's folder is the capture's own", error);
    return null;
  });
  const impls = SourceCore.implementations(summary).filter(i => i.dir !== null);
  const asked = params.get("impl");
  const impl = impls.find(i => i.name === SourceCore.implOf(impls.map(i => i.name), asked));
  const implPick = byId("implPick");
  const scenarioPick = byId("scenarioPick");
  implPick.append(...impls.map(i => option(i.name, i.title, i === impl)));
  if (!impl) {
    implPick.prepend(option("", "Pick an implementation", true));
    implPick.onchange = () => location.assign(address(params.get("run") || DEFAULT_RUN, null, null, implPick.value));
    return missing("No such implementation", "No implementation named “" + asked + "” was captured.");
  }
  const catalog = await capture(impl.dir + "index.json", true);
  const names = catalog.scenarios.map(s => s.name);
  const run = params.get("run");
  const name = SourceCore.runOf(names, run || (names.includes(DEFAULT_RUN) ? DEFAULT_RUN : ""));
  scenarioPick.append(...catalog.scenarios.map(s => option(s.name, s.name + (s.passed ? "" : " (fails)"), s.name === name)));
  scenarioPick.onchange = () => location.assign(address(scenarioPick.value, null, null, impl.name));
  if (!name) {
    scenarioPick.prepend(option("", "Pick a scenario", true));
    return missing("No such run", "No run named “" + run + "” was captured.");
  }
  const [data, spec, scenario, idIndex] = await Promise.all([
    capture(impl.dir + encodeURIComponent(name) + ".json", true), capture("src/SPEC.md"),
    capture("src/scenarios/" + name + ".txt"),
    capture("ids.json", true).catch(error => {
      console.warn("Simulation: no ids.json, so id chips cannot link to source", error);
      return null;
    })]);
  const files = data.runs.map(r => r.file);
  const shown = data.runs[SourceCore.runIndex(files, name, params.get("log"))];
  const runPick = byId("runPick");
  runPick.append(...files.map(file => option(file, SourceCore.runLabel(name, file), file === shown.file)));
  runPick.hidden = files.length < 2;
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    scenarioPick.value = name;
    implPick.value = impl.name;
    runPick.value = shown.file;
  });
  const step = () => SourceCore.stepOf(location.hash.slice(1)) || 0;
  runPick.onchange = () => {
    const to = data.runs[files.indexOf(runPick.value)];
    location.assign(address(name, to.file, SourceCore.stepIn(shown, to, step()), impl.name));
  };
  implPick.onchange = async () => {
    const target = impls.find(i => i.name === implPick.value);
    let href = address(name, null, null, target.name);
    try {
      const other = await capture(target.dir + encodeURIComponent(name) + ".json", true);
      const to = other.runs[SourceCore.runIndex(other.runs.map(r => r.file), name, SourceCore.runLabel(name, shown.file))];
      href = address(name, to.file, SourceCore.stepIn(shown, to, step()), target.name);
    } catch (error) {
      console.warn("Simulation: no " + target.title + " run of " + name, error);
    }
    location.assign(href);
  };
  // The scenario file's first comment names it: "# S5, a car stays on the span: …".
  const [id, ...words] = scenario.split("\n")[0].replace(/^#\s*/, "").split(":")[0].split(", ");
  const said = words.join(", ") || name;
  document.querySelector("h1").textContent = id + "\u00a0 " + said[0].toUpperCase() + said.slice(1);
  document.title = id + " · " + impl.title + " · Lift bridge simulation";
  byId("revision").textContent = SourceCore.languageName(data.implementation) +
    " · " + data.date + " · " + data.sha.slice(0, 7) + " · Full player ↗";
  replay(impl, data, shown, spec, idIndex, Math.min(start, shown.lines.length));
}

main().catch(error => { byId("event").textContent = error.message; });
