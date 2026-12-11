// The landing page's pure part: the summary table's rows (Site for grading, Q23) and the
// guided path's headline facts (Q9), each read from the capture (runs/summary.json,
// runs/ids.json, runs/index.json, runs/model.json, runs/s1_main.json). No DOM: index.html
// draws, and `node --test 'site/*.test.js'` tests this file (landing-core.test.js).
// The coverage counts come from SourceCore.coverageCounts; the trace page counts with the
// same function (#262) (Q10). An implementation's name is SourceCore.languageName's.
(function (root) {
  "use strict";
  const SourceCore = typeof module === "object" && module.exports ? require("./source-core.js") : root.SourceCore;

  const name = (language) => SourceCore.languageName(language);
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
      language: name(row.name),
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

  // A kind's coverage as one sentence ({ label, exercised, total }, as SourceCore.coverageCounts
  // gives it), for the Tests stop and the coverage list alike (Q10).
  const coverageLine = (c) => c.label + ": " + of(c.exercised, c.total) + " exercised by a scenario line";

  // The language of a scenario's captured file (s1_main.json, say): the one the file names,
  // or, in a capture from before files named it, the one whose runs are in runs/ itself
  // (summary.json's folder ""); null if neither says.
  function scenarioLanguage(summary, file) {
    const root = summary && summary.implementations.find((r) => r.dir === "");
    return (file && (file.implementation || (root && root.name))) || null;
  }

  // The headline fact of each stop of the guided path, in the brief's order (Q9), from the
  // capture: "Not captured yet." for a stop whose data is missing.
  function headlineFacts({ summary, ids, index, model, s1 }) {
    const missing = "Not captured yet.";
    const coverage = ids ? SourceCore.coverageCounts(ids) : [];
    // How many ids of a kind the trace page lists, counted or not by coverageCounts (Q10).
    const listed = ids ? SourceCore.traceIds(ids) : [];
    const total = (kind) => listed.filter((id) => SourceCore.kindOf(id) === kind).length;
    const rows = summary ? summary.implementations : null;
    const facts = {};

    const language = scenarioLanguage(summary, s1);
    const lines = s1 && s1.runs && s1.runs[0] && s1.runs[0].lines;
    facts.problem = language && lines && lines.length
      ? "S1, the main opening, is " + count(lines.length, "logged message", "logged messages") + " over "
        + SourceCore.seconds(lines[lines.length - 1][0]) + " in the captured " + name(language) + " run." : missing;
    facts.requirements = ids
      ? count(total("J"), "journey", "journeys") + ", " + total("A") + " alternative and " + total("E")
        + " exception flows, and " + count(total("P"), "temporal property", "temporal properties") + "." : missing;
    facts.design = ids && rows
      ? count(total("T"), "numbered transition", "numbered transitions") + ", decided in "
        + rows.map((r, i) => r.decision_lines.total + (i ? " of " : " lines of ") + name(r.name))
          .join(", ").replace(/, ([^,]*)$/, " and $1") + "." : missing;
    const transitions = coverage.find((c) => c.kind === "T");
    facts.tests = index && transitions
      ? count(index.scenarios.length, "scenario", "scenarios") + ". " + coverageLine(transitions) + "." : missing;
    facts.solution = rows
      ? "Scenarios passing tracecheck and safetycheck: "
        + rows.map((r) => name(r.name) + " " + of(r.scenarios.passed, r.scenarios.total)).join(", ") + "." : missing;
    // The language with SPARK proof tags, as summary.json counts them (Ada's).
    const spark = rows && rows.find((r) => "proof" in r.tags.kinds);
    facts.verification = model && spark
      ? "TLC: " + model.invariants.length + " invariants and " + model.properties.length + " properties "
        + (model.passed ? "hold" : "checked") + " over " + grouped(model.distinct) + " distinct states. SPARK: "
        + count(spark.tags.kinds.proof, "proof tag", "proof tags") + " in " + name(spark.name) + "." : missing;
    facts.process = summary ? "Every run captured at commit " + summary.sha.slice(0, 7) + " on " + day(summary.date) + "." : missing;
    return facts;
  }

  const api = { summaryRows, headlineFacts, coverageLine, scenarioLanguage };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LandingCore = api;
})(this);
