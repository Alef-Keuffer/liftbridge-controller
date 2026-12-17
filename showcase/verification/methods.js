"use strict";

// Grader experience, Q25, Q45, Q47a; ADR-0015, ADR-0016.
const RUNS = "../site/runs/";
const REPO = "https://github.com/Alef-Keuffer/liftbridge-controller";
const LANGUAGES = [["ada", "", "Ada"], ["java", "java/", "Java"], ["rust", "rust/", "Rust"]];
const el = Page.el;
const byId = id => document.getElementById(id);
const methods = () => [...document.querySelectorAll(".method")];

function lineHolding(lines, text, path) {
  const found = lines.flatMap((line, i) => (line.includes(text) ? [i + 1] : []));
  if (found.length !== 1) throw new Error(found.length + " lines of " + path + " at the capture hold " + text);
  return found[0];
}

// Grader experience, Q11
function requirement(lines, id) {
  const cells = i => lines[i].slice(2, -2).split(" | ");
  const at = lines.findIndex(text => text.startsWith("| " + id + " |"));
  if (at < 0) throw new Error("SPEC.md holds no " + id);
  let header = at;
  while (header > 0 && lines[header - 1].startsWith("|")) header--;
  return { line: at + 1, header: cells(header).slice(1), cells: cells(at).slice(1) };
}

function inline(text, into) {
  const plain = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  for (const part of plain.split(/(`[^`]+`)/)) {
    if (part.startsWith("`")) into.append(el("code", "", part.slice(1, -1)));
    else into.append(part.replace(/\*\*?/g, ""));
  }
  return into;
}

function select(id, focus) {
  const chosen = byId(id);
  if (!chosen || !chosen.classList.contains("method")) return;
  for (const m of methods()) {
    if (m === chosen) m.setAttribute("aria-current", "true");
    else m.removeAttribute("aria-current");
  }
  const query = new URLSearchParams(location.search);
  query.set("method", id);
  history.replaceState(history.state, "", "?" + query + location.hash);
  if (focus) chosen.focus();
}

function results(summary, model) {
  const each = (key, word) => summary.implementations.map(impl => {
    const name = LANGUAGES.find(([n]) => n === impl.name)[2];
    return name + " " + impl.scenarios[key] + " / " + impl.scenarios.total + " " + word + " (" + impl.runs + " runs)";
  }).join(" · ");
  const ada = summary.implementations.find(impl => impl.name === "ada");
  const tags = summary.implementations.map(impl => Object.entries(impl.tags.kinds)
    .filter(([kind]) => ["aunit", "junit", "rust_test"].includes(kind))
    .map(([kind, n]) => ({ aunit: "AUnit", junit: "JUnit", rust_test: "Rust tests" })[kind] + " " + n)).flat();
  const commands = summary.implementations.map(impl => el("code", "", impl.command.text));
  const result = key => document.querySelector("[data-result=" + key + "]");
  result("expected").textContent = each("tracecheck", "scenarios match");
  result("safety").textContent = each("safetycheck", "scenarios safe");
  result("unit").replaceChildren(...commands.flatMap((c, i) => (i ? [", ", c] : [c])),
    summary.implementations.every(impl => impl.command.exit === 0) ? " exited 0. " : " did not all pass. ",
    "Verifies tags: " + tags.join(", ") + ".");
  result("tlc").textContent = (model.passed ? "No error found" : "Error found") + " · " +
    model.distinct.toLocaleString("en-GB") + " distinct states · depth " + model.depth +
    " · TLC " + model.version + " · " + model.date + " · " + model.sha.slice(0, 7);
  result("proof").replaceChildren(el("code", "", ada.command.text),
    ada.command.checks.includes("proves every SPARK unit") && ada.command.exit === 0 ? " proves every SPARK unit: exit 0. " : " did not prove every unit. ",
    ada.tags.kinds.proof + " SPARK proof locations carry Verifies tags.");
}

function s3Counts(captures) {
  const rows = document.querySelectorAll("#s3 tbody tr");
  const seen = [0, 0, 0, 0];
  captures.forEach((capture, column) => {
    rows.forEach((row, i) => {
      const n = capture.runs.filter(run => run.tracecheck.matched === i + 1).length;
      seen[i] += n;
      row.children[column + 1].textContent = String(n);
    });
  });
  const unseen = seen.flatMap((n, i) => (n ? [] : [String(i + 1)]));
  const total = captures.reduce((n, c) => n + c.runs.length, 0);
  byId("unobserved").textContent = (unseen.length ? "No run took order " + unseen.join(" or ") + ". " : "") +
    "T19 appeared in " + (seen[2] + seen[3]) + " of " + total + " runs. Ten runs sample the scheduler: they cannot show " +
    "that an order never happens or always works, so T19 also has unit tests and TLC.";
}

async function load() {
  const captured = SourceDrawer.fetcher(RUNS + "src/");
  const [summary, model, ...s3] = await Promise.all([
    Page.json(RUNS + "summary.json", "capture unavailable"),
    Page.json(RUNS + "model.json", "TLC run unavailable"),
    ...LANGUAGES.map(([, dir]) => Page.json(RUNS + dir + "s3_give_up_race.json", "S3 unavailable")),
  ]);
  const revision = "Capture " + summary.date + " · " + summary.sha.slice(0, 7);
  const inspector = SourceInspector.create({
    fetchText: captured,
    permalink: (path, n) => REPO + "/blob/" + summary.sha + "/" + path + "?plain=1#L" + n,
    revision,
    fallbackFocus: () => document.querySelector(".method[aria-current]"),
  });
  const texts = {};
  const linesOf = async path => (texts[path] ??= (await captured(path)).split("\n"));
  const open = async (a, path, find) => {
    const line = lineHolding(await linesOf(path), find, path);
    return inspector.link(a, path, line, path.endsWith(".md") ? "r" : undefined);
  };

  byId("source").replaceChildren("Results from the ", Object.assign(el("a", "", revision.toLowerCase()), { href: REPO + "/commit/" + summary.sha }),
    ", the TLC run of " + model.date + " · " + model.sha.slice(0, 7) + ", and the source files copied at the capture.");

  for (const a of document.querySelectorAll("a[data-src]")) await open(a, a.dataset.src, a.dataset.find);
  for (const cell of document.querySelectorAll("td[data-src]")) {
    const a = el("a", "");
    a.dataset.find = cell.dataset.find;
    const line = lineHolding(await linesOf(cell.dataset.src), cell.dataset.find, cell.dataset.src);
    a.textContent = cell.dataset.src + ":" + line;
    cell.append(inspector.link(a, cell.dataset.src, line));
  }

  const test = await linesOf("TEST.md");
  for (const row of document.querySelectorAll("#criteria tr[data-criterion]")) {
    const n = row.dataset.criterion;
    const line = test.findIndex(text => text.startsWith(n + ". **")) + 1;
    if (!line) throw new Error("TEST.md holds no criterion " + n);
    row.children[1].append(inspector.link(el("a", "cite", "TEST.md:" + line), "TEST.md", line, "r"));
  }

  const spec = await linesOf("SPEC.md");
  for (const box of document.querySelectorAll(".cards")) {
    for (const id of box.dataset.ids.split(" ")) {
      const req = requirement(spec, id);
      const card = el("article", "card");
      card.dataset.id = id;
      const head = el("p", "card-head");
      head.append(el("strong", "", id), inspector.link(el("a", "cite", "SPEC.md:" + req.line), "SPEC.md", req.line, "r"));
      const list = el("dl");
      req.cells.forEach((cell, n) => list.append(el("dt", "", req.header[n]), inline(cell, el("dd"))));
      card.append(head, list);
      box.append(card);
    }
  }

  results(summary, model);
  s3Counts(s3);
  // The browser jumps to the fragment before the capture fills the page above it.
  if (location.hash) byId(location.hash.slice(1))?.scrollIntoView();

  const follow = event => {
    const holder = event.target.closest(".method, [data-method]");
    if (holder) select(holder.classList.contains("method") ? holder.id : holder.dataset.method, false);
  };
  document.addEventListener("focusin", follow);
  document.addEventListener("click", follow, true);
  for (const button of document.querySelectorAll("[data-select]")) {
    button.addEventListener("click", () => select(button.dataset.select, true));
  }
  select(new URLSearchParams(location.search).get("method") || "expected", false);
  inspector.persist(null, tab => tab.view !== "s" && !tab.path.includes(".."));
  document.body.dataset.ready = "true";
}

load().catch(error => {
  byId("source").textContent = "Could not read the capture. " + error.message;
  byId("source").classList.add("failed");
});
