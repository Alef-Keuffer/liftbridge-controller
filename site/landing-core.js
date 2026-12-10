// The landing page's pure part: the summary table's rows (Site for grading, Q23) and the
// guided path's headline facts (Q9), each read from the capture (runs/summary.json,
// runs/ids.json, runs/index.json, runs/model.json, runs/s1_main.json). No DOM: index.html
// draws, and `node --test 'site/*.test.js'` tests this file (landing-core.test.js).
// The coverage counts come from SourceCore.coverageCounts, which the trace page uses too (Q10).
(function (root) {
  "use strict";
  const SourceCore = typeof module === "object" && module.exports ? require("./source-core.js") : root.SourceCore;

  const LANGUAGES = { ada: "Ada", java: "Java", rust: "Rust" };
  const of = (n, total) => n + " of " + total;

  // Ada's controllers are a spec (.ads), where its SPARK contracts are, and a body (.adb):
  // Q23 counts both, so the row says how they split. A language with one kind of file has no parts.
  const PARTS = { adb: "bodies (.adb)", ads: "specs with SPARK contracts (.ads)" };
  function decisionParts(files) {
    const lines = {};
    for (const [path, n] of files) {
      const ext = path.slice(path.lastIndexOf(".") + 1);
      lines[ext] = (lines[ext] || 0) + n;
    }
    const exts = Object.keys(lines);
    if (exts.length < 2) return [];
    return exts.sort().map((ext) => ({ label: PARTS[ext] || "." + ext, lines: lines[ext] }));
  }

  // One row per language, in the capture's order (Q23).
  function summaryRows(summary) {
    return ((summary && summary.implementations) || []).map((row) => ({
      language: LANGUAGES[row.name] || row.name,
      folder: row.dir || row.name + "/",
      command: row.command.text,
      exit: row.command.exit,
      checks: row.command.checks,
      tracecheck: of(row.scenarios.tracecheck, row.scenarios.total),
      safetycheck: of(row.scenarios.safetycheck, row.scenarios.total),
      passed: row.command.exit === 0 && row.scenarios.passed === row.scenarios.total,
      decisionLines: row.decision_lines.total,
      decisionParts: decisionParts(row.decision_lines.files),
      implements: row.tags.implements,
      verifies: row.tags.verifies,
    }));
  }

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = (iso) => { const [y, m, d] = iso.split("-"); return Number(d) + " " + MONTHS[Number(m) - 1] + " " + y; };
  const grouped = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const count = (n, one, many) => n + " " + (n === 1 ? one : many);

  // The headline fact of each stop of the guided path, in the brief's order (Q9), from the
  // capture: "Not captured yet." for a stop whose data is missing.
  function headlineFacts({ summary, ids, index, model, s1 }) {
    const missing = "Not captured yet.";
    const coverage = ids ? SourceCore.coverageCounts(ids) : [];
    // How many ids of a kind the trace page lists, counted or not by coverageCounts (Q10).
    const listed = ids ? SourceCore.traceIds(ids) : [];
    const total = (kind) => listed.filter((id) => new RegExp("^" + kind + "\\d").test(id)).length;
    const rows = summary ? summary.implementations : null;
    const facts = {};

    const lines = s1 && s1.runs && s1.runs[0] && s1.runs[0].lines;
    facts.problem = lines && lines.length
      ? "S1, the main opening, is " + count(lines.length, "logged message", "logged messages") + " over "
        + SourceCore.seconds(lines[lines.length - 1][0]) + " in the captured Ada run." : missing;
    facts.requirements = ids
      ? count(total("J"), "journey", "journeys") + ", " + total("A") + " alternative and " + total("E")
        + " exception flows, and " + count(total("P"), "temporal property", "temporal properties") + "." : missing;
    facts.design = ids && rows
      ? count(total("T"), "numbered transition", "numbered transitions") + ", decided in "
        + rows.map((r, i) => r.decision_lines.total + (i ? " of " : " lines of ") + (LANGUAGES[r.name] || r.name))
          .join(", ").replace(/, ([^,]*)$/, " and $1") + "." : missing;
    const transitions = coverage.find((c) => c.kind === "T");
    facts.tests = index && transitions
      ? count(index.scenarios.length, "scenario", "scenarios") + ". " + transitions.label + ": "
        + of(transitions.exercised, transitions.total) + " exercised by a scenario line." : missing;
    facts.solution = rows
      ? "Scenarios passing tracecheck and safetycheck: "
        + rows.map((r) => (LANGUAGES[r.name] || r.name) + " " + of(r.scenarios.passed, r.scenarios.total)).join(", ") + "." : missing;
    const ada = rows && rows.find((r) => r.name === "ada");
    facts.verification = model && ada
      ? "TLC: " + model.invariants.length + " invariants and " + model.properties.length + " properties "
        + (model.passed ? "hold" : "checked") + " over " + grouped(model.distinct) + " distinct states. SPARK: "
        + count(ada.tags.kinds.proof || 0, "proof tag", "proof tags") + " in Ada." : missing;
    facts.process = summary ? "Every run captured at commit " + summary.sha.slice(0, 7) + " on " + day(summary.date) + "." : missing;
    return facts;
  }

  const api = { summaryRows, headlineFacts };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LandingCore = api;
})(this);
