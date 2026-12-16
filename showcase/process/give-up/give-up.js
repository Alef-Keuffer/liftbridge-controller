"use strict";

const RUNS = "../../site/runs/";
const NAME = "s3_give_up_race";
const REPO = "https://github.com/Alef-Keuffer/liftbridge-controller";
const byId = id => document.getElementById(id);
const el = Page.el;

// The first run, in the order of captures, that matched one of `alternatives`, with its first
// line whose ids hold `transition`: its 1-based player step, time, message and ids.
function selectedEvent(captures, alternatives, transition) {
  for (const capture of captures) {
    for (const run of capture.runs) {
      if (!alternatives.includes(run.tracecheck.matched)) continue;
      const i = run.ids.findIndex(ids => ids.includes(transition));
      if (i >= 0) return { capture, run, step: i + 1, ms: run.lines[i][0], message: run.lines[i][1], ids: run.ids[i] };
    }
  }
  return null;
}

function outcome(card, captures) {
  const alternatives = card.dataset.alternatives.split(" ").map(Number);
  const all = captures.flatMap(c => c.runs);
  const matched = all.filter(run => alternatives.includes(run.tracecheck.matched)).length;
  const event = selectedEvent(captures, alternatives, card.dataset.transition);
  const box = card.querySelector(".event");
  box.removeAttribute("role");
  if (!event) {
    box.replaceChildren(el("span", "", "No captured run took " + card.dataset.transition + "."));
    return;
  }
  const { capture, run, step } = event;
  const a = el("a");
  a.href = "../../simulation/index.html" + SourceCore.playerHref(NAME, run.file, step, capture.implementation).slice("player.html".length);
  a.append(el("span", "run", SourceCore.languageName(capture.implementation) + " " + SourceCore.runLabel(NAME, run.file) + ", step " + step),
    el("span", "t", (event.ms / 1000).toFixed(3) + " s"), el("code", "", event.message), ...event.ids.map(id => el("span", "id", id)));
  box.replaceChildren(a, el("span", "count", matched + " of " + all.length + " captured runs ended this way."));
}

// Served from the repository rather than the offline build, a cited link opens its file on GitHub.
function unbuiltLinks(process, capture) {
  for (const a of document.querySelectorAll("a[data-excerpt]")) {
    a.href = REPO + "/blob/" + (a.dataset.process ? process + "/" + a.dataset.process : capture + "/" + a.dataset.capture);
  }
}

async function main() {
  const captures = await Promise.all(["", "java/", "rust/"].map(dir => Page.json(RUNS + dir + NAME + ".json")));
  const process = document.querySelector("[data-revision]").dataset.revision;
  byId("process").textContent = process.slice(0, 7);
  byId("capture").textContent = captures[0].sha.slice(0, 7) + " of " + captures[0].date;
  unbuiltLinks(process, captures[0].sha);
  for (const card of document.querySelectorAll(".outcomes article")) outcome(card, captures);
}

main().catch(error => {
  for (const box of document.querySelectorAll(".outcomes .event")) box.textContent = "Could not load the S3 capture: " + error.message;
  throw error;
});
