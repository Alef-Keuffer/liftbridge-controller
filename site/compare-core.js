(function (root) {
  "use strict";

  // Rows across the columns, one column per captured run in `runs` (null for a language
  // with no captured run), in the expected log's order. An expected line gets one row,
  // holding each run's log line that matched it ({ ms, text, step }, step its 1-based
  // line number in its run, null where a run has
  // none); a `...` gap gets as many rows (gap: true) as the most lines any run logged
  // in it, stacked in each run's order, the lines of a row in a gap being unrelated.
  // `first` marks an expected line's first row; each row carries that line's narration
  // (its comment) and label, and `differs` when, outside a gap, the captured runs' cells
  // are not all the same text (a run with no line there counts as different). A log line that matched none (its run
  // passed no alternative) goes to its column's `unaligned` list instead.
  function alignRuns(runs) {
    const byLine = new Map(), unaligned = runs.map(() => []);
    runs.forEach((run, column) => {
      if (!run) return;
      run.lines.forEach(([ms, text], i) => {
        const entry = run.expected[i];
        if (!entry) {
          unaligned[column].push({ ms, text, step: i + 1 });
          return;
        }
        if (!byLine.has(entry.line)) {
          byLine.set(entry.line, { gap: entry.gap, narration: entry.narration, label: entry.label, columns: runs.map(() => []) });
        }
        byLine.get(entry.line).columns[column].push({ ms, text, step: i + 1 });
      });
    });
    const rows = [];
    for (const line of [...byLine.keys()].sort((a, b) => a - b)) {
      const { gap, narration, label, columns } = byLine.get(line);
      const height = Math.max(...columns.map((c) => c.length));
      for (let k = 0; k < height; k++) {
        const cells = columns.map((c) => c[k] || null);
        const texts = cells.filter((c, column) => runs[column]).map((c) => (c ? c.text : null));
        rows.push({ line, gap, narration, label, first: k === 0, cells, differs: !gap && new Set(texts).size > 1 });
      }
    }
    return { rows, unaligned };
  }

  // Why the rows are staggered when the columns ({ title, run }, run null for a language
  // with none) matched different alternatives of an `or` expected log: each alternative
  // has its own lines, so `alignRuns` puts such runs on different rows, and nothing
  // lines them up across alternatives. Null when the matched runs share one alternative.
  function alternativesNote(columns) {
    const matched = columns.filter((c) => c.run && c.run.tracecheck && c.run.tracecheck.matched);
    if (new Set(matched.map((c) => c.run.tracecheck.matched)).size < 2) return null;
    return "The runs matched different alternatives of the expected log (" +
      matched.map((c) => c.title + " alternative " + c.run.tracecheck.matched).join(", ") + "). " +
      "Each alternative has its own lines, so a row lines up only the runs that matched the same alternative.";
  }

  const api = { alignRuns, alternativesNote };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CompareCore = api;
})(this);
