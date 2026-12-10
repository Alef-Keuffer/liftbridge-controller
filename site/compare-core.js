// The compare page's pure part: the captured runs of one scenario by Ada, Java and
// Rust, lined up by the expected line `tracecheck.align` matched each log line to
// (Site for grading, Q6, Q15). No DOM: compare.html draws, and
// `node --test 'site/*.test.js'` tests this file (compare-core.test.js). The page
// rechecks nothing: it reads the match capture.py recorded with each line.
(function (root) {
  "use strict";

  // Rows across the columns, one column per captured run in `runs` (null for a language
  // with no captured run), in the expected log's order. An expected line gets one row,
  // holding each run's log line that matched it ({ ms, text }, null where a run has
  // none); a `...` gap gets as many rows (gap: true) as the most lines any run logged
  // in it, stacked in each run's order, the lines of a row in a gap being unrelated.
  // `first` marks an expected line's first row; each row carries that line's narration
  // (its comment) and label. A log line that matched none (its run
  // passed no alternative) goes to its column's `unaligned` list instead.
  function alignRuns(runs) {
    const byLine = new Map(), unaligned = runs.map(() => []);
    runs.forEach((run, column) => {
      if (!run) return;
      run.lines.forEach(([ms, text], i) => {
        const entry = run.expected[i];
        if (!entry) {
          unaligned[column].push({ ms, text });
          return;
        }
        if (!byLine.has(entry.line)) {
          byLine.set(entry.line, { gap: entry.gap, narration: entry.narration, label: entry.label, columns: runs.map(() => []) });
        }
        byLine.get(entry.line).columns[column].push({ ms, text });
      });
    });
    const rows = [];
    for (const line of [...byLine.keys()].sort((a, b) => a - b)) {
      const { gap, narration, label, columns } = byLine.get(line);
      const height = Math.max(...columns.map((c) => c.length));
      for (let k = 0; k < height; k++) rows.push({ line, gap, narration, label, first: k === 0, cells: columns.map((c) => c[k] || null) });
    }
    return { rows, unaligned };
  }

  // The three implementations in the columns' order, each with the folder of its runs
  // under runs/ (`dir`): the one summary.json lists, null if it lists none for it; with
  // no summary.json, the folder capture.py writes (Language.out).
  const IMPLEMENTATIONS = [["ada", "Ada/SPARK", ""], ["java", "Java", "java/"], ["rust", "Rust", "rust/"]];
  function implementations(summary) {
    const listed = summary ? new Map(summary.implementations.map((i) => [i.name, i.dir])) : null;
    return IMPLEMENTATIONS.map(([name, title, dir]) => ({ name, title, dir: listed ? (listed.has(name) ? listed.get(name) : null) : dir }));
  }

  const api = { alignRuns, implementations };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CompareCore = api;
})(this);
