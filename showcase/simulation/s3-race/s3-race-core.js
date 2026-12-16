// Grader experience Q24; TEST.md, section 3.3.
(function (root) {
  "use strict";

  const GREEN = "Out(River, Signal(Green))";
  const RELEASE = "Out(River, Release)";

  // One line of an expected log: its 1-based number, its time label (as "t1"), the message,
  // the bound after it ("within 20000 of t1") and its comment.
  function parseLine(text, line) {
    const hash = text.indexOf("#");
    const code = (hash < 0 ? text : text.slice(0, hash)).trim();
    const comment = hash < 0 ? "" : text.slice(hash + 1).trim();
    const labelled = /^(t\d+):\s*(.*)$/.exec(code);
    const body = labelled ? labelled[2] : code;
    const bounded = /^(.*?\))\s+((?:within|after)\s.*)$/.exec(body);
    return { line, label: labelled ? labelled[1] : null, message: bounded ? bounded[1] : body, bound: bounded ? bounded[2] : "", comment };
  }

  // The alternatives of an expected log, split at its "or" lines. Each has the comment
  // just before its first entry as `heading`, and as `race` its lines from the one
  // labelled t1 through the river's first Release.
  function alternatives(text) {
    const blocks = [[]];
    text.split("\n").forEach((raw, i) => {
      if (raw.trim() === "or") blocks.push([]);
      else blocks[blocks.length - 1].push({ raw, line: i + 1 });
    });
    return blocks.map((block) => {
      const first = block.findIndex(({ raw }) => raw.trim() && !raw.trimStart().startsWith("#"));
      const heading = [];
      for (let i = first - 1; i >= 0 && block[i].raw.trimStart().startsWith("#"); i--) {
        heading.unshift(block[i].raw.trimStart().replace(/^#\s?/, ""));
      }
      const entries = block.slice(first).filter(({ raw }) => raw.trim() && !raw.trimStart().startsWith("#"))
        .map(({ raw, line }) => parseLine(raw, line));
      const start = entries.findIndex((e) => e.label === "t1");
      const end = entries.findIndex((e, i) => i > start && e.message === RELEASE);
      return { heading: heading.join(" "), race: entries.slice(start, end + 1) };
    });
  }

  // Per capture, in the order given: its implementation, how many runs matched each of the
  // `count` alternatives, and the files of the runs that matched each.
  function tally(captures, count) {
    return captures.map(({ implementation, runs }) => {
      const matched = Array.from({ length: count }, () => []);
      for (const run of runs) matched[run.tracecheck.matched - 1].push(run.file);
      return { implementation, counts: matched.map((files) => files.length), matched };
    });
  }

  const totals = (rows) => rows[0].counts.map((_, i) => rows.reduce((sum, row) => sum + row.counts[i], 0));

  // A captured run's lines from the green its expected log labels t1 through the river's
  // next Release: each line's player step (1-based), its time from the green, message and ids.
  function raceWindow(run) {
    const start = run.lines.findIndex(([, message], i) => message === GREEN && (run.expected[i] || {}).label === "t1");
    const end = run.lines.findIndex(([, message], i) => i > start && message === RELEASE);
    const t0 = run.lines[start][0];
    return run.lines.slice(start, end + 1).map(([ms, message], i) =>
      ({ step: start + i + 1, ms: ms - t0, message, ids: run.ids[start + i] || [] }));
  }

  // The 1-based number of the one line of `text` holding `phrase`; throws unless exactly one does.
  function lineOf(text, phrase) {
    const found = text.split("\n").flatMap((line, i) => (line.includes(phrase) ? [i + 1] : []));
    if (found.length !== 1) throw new Error(found.length + " lines hold \"" + phrase + "\"");
    return found[0];
  }

  const api = { alternatives, tally, totals, raceWindow, lineOf };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.S3Race = api;
})(this);
