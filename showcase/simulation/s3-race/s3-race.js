"use strict";

const RUNS = "../../site/runs/";
const NAME = "s3_give_up_race";
const REPO = "https://github.com/Alef-Keuffer/liftbridge-controller";
const OUTCOMES = ["Outcome 1: the boat enters first", "Outcome 2: the boat sees red and stays",
  "Outcome 3, order a: the boat passed before red took effect", "Outcome 3, order b: the boat passed before red took effect"];
const byId = id => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const seconds = ms => (ms / 1000).toFixed(3) + " s";
const runName = file => file.slice(NAME.length + 1).replace(/\.actual\.txt$/, "").replace(/^run(\d+)$/, "run $1");
const language = key => SourceCore.languageName(key);
const stepHref = (impl, file, step) => "../index.html" + SourceCore.playerHref(NAME, file, step, impl).slice("player.html".length);

async function json(path) {
  const response = await fetch(RUNS + path);
  if (!response.ok) throw new Error(path + ": " + response.status);
  return response.json();
}

async function text(path) {
  const response = await fetch(RUNS + path);
  if (!response.ok) throw new Error(path + ": " + response.status);
  return response.text();
}

function orders(alternatives, totals) {
  const box = byId("orders");
  box.replaceChildren(...alternatives.map((alternative, i) => {
    const card = el("article", totals[i] ? "order" : "order unobserved");
    card.id = "alternative-" + (i + 1);
    card.append(el("p", "label", "Alternative " + (i + 1)), el("h3", "", OUTCOMES[i]),
      el("p", "heading", alternative.heading),
      el("p", "count", totals[i] ? totals[i] + (totals[i] === 1 ? " run matched" : " runs matched") : "Unobserved at this capture"));
    const list = el("ol", "race");
    for (const line of alternative.race) {
      const item = el("li");
      item.value = line.line;
      item.append(el("code", "", (line.label ? line.label + ": " : "") + line.message));
      if (line.comment) item.append(el("span", "comment", line.comment));
      list.append(item);
    }
    card.append(list);
    return card;
  }));
}

function tallyTable(rows, totals) {
  const table = byId("tally");
  const head = el("tr");
  head.append(el("th", "", "Language"), ...totals.map((_, i) => el("th", "", "Alternative " + (i + 1))), el("th", "", "Runs"));
  const body = el("tbody");
  const row = (name, counts) => {
    const tr = el("tr");
    tr.append(el("th", "", name), ...counts.map((n, i) => el("td", totals[i] ? "" : "unobserved", String(n))),
      el("td", "", String(counts.reduce((a, b) => a + b, 0))));
    return tr;
  };
  body.append(...rows.map(r => row(language(r.implementation), r.counts)));
  const foot = el("tfoot");
  foot.append(row("All", totals));
  const thead = el("thead");
  thead.append(head);
  table.replaceChildren(thead, body, foot);
}

function observed(rows, totals) {
  const runs = totals.reduce((a, b) => a + b, 0);
  const races = rows.flatMap(r => [2, 3].flatMap(i => r.matched[i].map(file =>
    language(r.implementation) + " " + runName(file) + " (alternative " + (i + 1) + ")")));
  const unobserved = totals.flatMap((n, i) => (n ? [] : [i + 1]));
  byId("observed").textContent = totals[1] + " of " + runs + " runs matched alternative 2. " +
    (races.length ? "Only " + races.join(", ") + " took T19. " : "No run took T19. ") +
    (unobserved.length === 1 ? "Alternative " + unobserved[0] + " was not observed." : "") +
    (unobserved.length > 1 ? "Alternatives " + unobserved.join(" and ") + " were not observed." : "");
  byId("t19").textContent = races.length + " of " + runs;
}

function example(capture, run, alternative) {
  const card = el("article", "example");
  card.append(el("p", "label", "Alternative " + alternative), el("h3", "", language(capture.implementation) + " " + runName(run.file)));
  const list = el("ol", "events");
  for (const row of S3Race.raceWindow(run)) {
    const a = el("a");
    a.href = stepHref(capture.implementation, run.file, row.step);
    a.title = "Open step " + row.step + " in Simulation";
    a.append(el("span", "t", seconds(row.ms)), el("code", "", row.message));
    for (const id of row.ids) a.append(el("span", "id", id));
    const item = el("li");
    item.append(a);
    list.append(item);
  }
  card.append(list);
  return card;
}

function examples(captures, rows) {
  const first = picks => {
    for (const i of picks) {
      for (const [c, r] of rows.entries()) {
        if (r.matched[i].length) return [captures[c], captures[c].runs.find(run => run.file === r.matched[i][0]), i + 1];
      }
    }
    return null;
  };
  const shown = [first([1]), first([2, 3])].filter(Boolean);
  byId("examples").replaceChildren(...shown.map(args => example(...args)));
  if (shown.length < 2) byId("examples").append(el("p", "note", "No run of this capture took T19."));
}

async function cite(sha) {
  for (const a of document.querySelectorAll("a[data-cite]")) {
    const n = S3Race.lineOf(await text("src/" + a.dataset.cite), a.dataset.phrase);
    a.href = REPO + "/blob/" + sha + "/" + a.dataset.cite + "?plain=1#L" + n;
    a.title = a.dataset.cite + ":" + n + " at " + sha.slice(0, 7);
  }
}

async function main() {
  const captures = await Promise.all(["", "java/", "rust/"].map(dir => json(dir + NAME + ".json")));
  const alternatives = S3Race.alternatives(await text("src/scenarios/" + NAME + ".expected.txt"));
  const rows = S3Race.tally(captures, alternatives.length);
  const totals = S3Race.totals(rows);
  byId("revision").textContent = "Runs captured at " + captures[0].sha.slice(0, 7) + " on " + captures[0].date + ".";
  orders(alternatives, totals);
  tallyTable(rows, totals);
  observed(rows, totals);
  examples(captures, rows);
  await cite(captures[0].sha);
}

main().catch(error => {
  byId("orders").replaceChildren(el("p", "", "Could not load the S3 capture: " + error.message));
  throw error;
});
