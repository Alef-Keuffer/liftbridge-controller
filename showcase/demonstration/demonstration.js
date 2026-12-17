"use strict";

// Implements: D8. Each stop opens an existing page at a captured line or model
// step; the route only chooses where to start and decides nothing.
const RUNS = "../site/runs/";
const run = (name, log, line, occurrence = 1) => ({ name, log, line, occurrence });

const STOPS = [
  {
    id: "s1", title: "S1 · A car, then a boat", run: run("s1_main", null, "In(River, ApproachOccupied)"),
    point: "The bridge at rest lets a car cross, then a boat arrives and gets an opening: the road closes and confirms before the span moves.",
    ids: ["S1", "J1", "J2", "C4", "P1"],
    evidence: "Step to In(Road, BarriersDown): only then does the road send Release and the span controller Motor(Raise).",
    question: "What keeps the span down if the barriers never confirm? The road holds the span until BarriersDown (S12 shows the fault).",
  },
  {
    id: "s5", title: "S5 · A car stays on the span", run: run("s5_car_stays", null, "In(Road, BarriersDown)"),
    point: "The barriers are down but a car is still on the span. The road gives the span back only once the span is clear, so the boat waits.",
    ids: ["S5", "A1", "AS4", "P4"],
    evidence: "Step from BarriersDown through SpanClear and Release to Motor(Raise): about 30 s with the road closed and no timer forcing it.",
    question: "Why not give the span back after a timeout? A timer cannot know the car has left (ADR-0012); P4 allows the longer wait when a car stays.",
  },
  {
    id: "s3", title: "S3 · The race at the give-up", run: run("s3_give_up_race", "run8", "In(River, Timeout)"),
    point: "The boat reaches the signal just as the give-up time ends. Several orders are allowed, and the expected log lists each of them.",
    ids: ["S3", "T18", "T19", "T20", "P6", "P13"],
    evidence: "Run 8 opens at the give-up (T18) and the boat passes before Signal(Red) reaches the river (T19). Pick run 1 to see it stay at red (T20); both verdicts are the capture's own.",
    question: "How do you test a race you cannot control? Ten runs, an expected log with alternatives, and safetycheck on every whole log.",
  },
  {
    id: "s14", title: "S14 · The span never confirms", run: run("s14_span_stuck_raising", null, "Out(Span, Motor(Raise))"),
    point: "The span controller commands the raise, the span never says Raised, and after SPAN_TIME it raises the alarm and keeps the span.",
    ids: ["S14", "E3", "D6", "P11"],
    evidence: "Step from Motor(Raise) to In(Span, Timeout) 20 s later, then Alarm: neither side is granted the span.",
    question: "Why not retry the motor? D6 latches the fault: a span that did not move needs a person, not a second guess.",
  },
  {
    id: "s20", title: "S20 · The S5 wait under stress", run: run("s20_combined_stress", null, "In(Road, BarriersDown)", 2),
    point: "Across three openings with overlapping cars, a revoked MinOpen and turn-backs, the S5 wait comes back: a car still on the span holds the opening.",
    ids: ["S20", "T32", "T5", "T6", "T25", "A1"],
    evidence: "The car entered 27 s into the revoked MinOpen and crosses in CROSSING_TIME, so this wait is about 2 s, not S5's 31 s. Step from BarriersDown to SpanClear, then Release and Motor(Raise).",
    question: "How do you know the stress breaks no safety property? safetycheck reads the whole log; its verdict is in the header.",
  },
  {
    id: "compare", title: "Three languages, one expected log", href: () => "../compare/index.html?run=s3_give_up_race&log=run8",
    point: "Ada/SPARK, Java and Rust each ran S3 ten times. Each row lines up the lines that matched one expected line.",
    ids: ["S3", "D8", "D10"],
    evidence: "In run 8 Ada/SPARK matched alternative 3, Java and Rust alternative 2. Tick “Only rows that differ”.",
    question: "Why do the languages take different alternatives? Thread scheduling; every alternative listed is one the specification allows.",
  },
  {
    id: "counterexample", title: "A counterexample from TLC", model: { demo: "BrokenBarriers", action: "Broken" },
    point: "A mutant road controller releases the span before the barriers are down. TLC finds the trace where the span rises with them up.",
    ids: ["P1", "T3"],
    evidence: "This is the mutated T3: Release with the barriers up. Step to the last action, where Inv_Phys_P1 fails. The BoatPasses and SpanFault witnesses use the unchanged model.",
    question: "What does TLC give that the tests do not? Every interleaving of the bounded model, not the runs the scheduler happened to choose.",
  },
  {
    id: "people", title: "Human decisions and corrections", href: () => "../process/corrections/index.html",
    point: "Agents wrote much of the code; people decided the protocol and caught the agents' mistakes in review.",
    ids: ["ADR-0011", "ADR-0012"],
    evidence: "Each student's two corrections and PR #41's rejection. The give-up decision (../process/give-up/) follows one rule across the team.",
    question: "How did you know the agent was wrong? Review against SPEC.md, a failing scenario, or TLC; each example names which.",
  },
];

async function captured(file) {
  const response = await fetch(RUNS + file, { cache: "no-cache" });
  if (!response.ok) throw new Error(file + " unavailable");
  return response.json();
}

async function scenarioHref({ name, log, line, occurrence }) {
  const data = await captured(encodeURIComponent(name) + ".json");
  const shown = data.runs.find(r => !log || r.file === name + "." + log + ".actual.txt");
  if (!shown) throw new Error(name + " has no " + log);
  const at = shown.lines.map(([, text], i) => [text, i + 1]).filter(([text]) => text === line)[occurrence - 1];
  if (!at) throw new Error(name + " has no line " + line);
  return "../simulation/index.html?run=" + encodeURIComponent(name) + (log ? "&log=" + log : "") + "#step=" + at[1];
}

async function modelHref({ demo, action }) {
  const trace = await captured("model/" + demo + ".json");
  const step = trace.steps.findIndex(s => s.action.includes(action));
  if (step < 0) throw new Error(demo + " has no action " + action);
  return "../verification/model.html?demo=" + demo + "#step=" + step;
}

const startOf = stop => (stop.run ? scenarioHref(stop.run) : stop.model ? modelHref(stop.model) : Promise.resolve(stop.href()));

const byId = id => document.getElementById(id);
const frames = new Map();
const saved = (history.state && history.state.frames) || {};
let current = null;

const addressOf = frame => {
  const { pathname, search, hash } = frame.contentWindow.location;
  return pathname + search + hash;
};

function remember() {
  const state = {};
  for (const [id, frame] of frames) {
    if (frame.contentWindow.location.href !== "about:blank") state[id] = addressOf(frame);
  }
  history.replaceState({ frames: state }, "", location.href);
}

function matchTheme(frame) {
  const select = frame.contentDocument && frame.contentDocument.getElementById("theme");
  if (!select || select.value === byId("theme").value) return;
  select.value = byId("theme").value;
  select.dispatchEvent(new Event("change"));
}

function hideSiteChrome(frame) {
  const page = frame.contentDocument;
  if (!page || !page.head) return;
  const style = page.createElement("style");
  style.textContent = "body > header, body > footer { display: none }";
  page.head.append(style);
}

function showBridge(frame) {
  const page = frame.contentDocument;
  const scene = page && page.getElementById("scene");
  const count = page && page.getElementById("count");
  if (!scene || !count) return;
  const fit = () => {
    const { top, bottom } = scene.getBoundingClientRect();
    if (top < 0 || bottom > frame.contentWindow.innerHeight) scene.scrollIntoView({ block: "start" });
  };
  if (count.textContent) return fit();
  const watch = new frame.contentWindow.MutationObserver(() => { watch.disconnect(); fit(); });
  watch.observe(count, { childList: true, characterData: true, subtree: true });
}

async function frameOf(stop) {
  if (frames.has(stop.id)) return frames.get(stop.id);
  const frame = document.createElement("iframe");
  frame.title = stop.title;
  frame.dataset.stop = stop.id;
  frame.onload = () => { hideSiteChrome(frame); matchTheme(frame); showBridge(frame); };
  frames.set(stop.id, frame);
  byId("stage").append(frame);
  frame.src = saved[stop.id] || await startOf(stop);
  return frame;
}

function notes(stop) {
  byId("point").textContent = stop.point;
  byId("noteIds").textContent = stop.ids.join(" · ");
  byId("evidence").textContent = stop.evidence;
  byId("question").textContent = stop.question;
}

async function show(id) {
  const index = Math.max(0, STOPS.findIndex(s => s.id === id));
  const stop = STOPS[index];
  if (current) remember();
  current = stop;
  for (const button of byId("stops").children) {
    if (button.dataset.stop === stop.id) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  }
  byId("where").textContent = (index + 1) + " / " + STOPS.length + " · " + stop.title;
  byId("previous").disabled = index === 0;
  byId("next").disabled = index === STOPS.length - 1;
  notes(stop);
  if (location.hash !== "#stop=" + stop.id) history.replaceState(history.state, "", "#stop=" + stop.id);
  for (const [stopId, frame] of frames) frame.hidden = stopId !== stop.id;
  try {
    showBridge(await frameOf(stop));
    byId("message").hidden = true;
  } catch (error) {
    byId("message").textContent = error.message;
    byId("message").hidden = false;
  }
}

const move = by => {
  const to = STOPS[STOPS.indexOf(current) + by];
  if (to) show(to.id);
};

byId("stops").append(...STOPS.map((stop, i) => {
  const button = document.createElement("button");
  button.dataset.stop = stop.id;
  button.textContent = i + 1;
  button.title = stop.title;
  button.setAttribute("aria-label", (i + 1) + ". " + stop.title);
  button.onclick = () => show(stop.id);
  return button;
}));
byId("previous").onclick = () => move(-1);
byId("next").onclick = () => move(1);
byId("toggleNotes").onclick = () => {
  const open = byId("notes").hidden;
  byId("notes").hidden = !open;
  byId("toggleNotes").setAttribute("aria-expanded", String(open));
};
byId("open").onclick = () => {
  const frame = frames.get(current.id);
  if (frame) location.assign(addressOf(frame));
};
// Presentation clickers send PageUp and PageDown; inside a stop's page its own keys apply.
document.addEventListener("keydown", event => {
  const by = { PageUp: -1, PageDown: 1 }[event.key];
  if (by === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  move(by);
});
byId("theme").addEventListener("change", () => frames.forEach(matchTheme));
window.addEventListener("pagehide", () => { if (current) remember(); });
window.addEventListener("hashchange", () => show(location.hash.replace(/^#stop=/, "")));
show(location.hash.replace(/^#stop=/, ""));
