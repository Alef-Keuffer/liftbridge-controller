// The source panel's pure part: block ranges, line to block, the language of a
// file and of each Markdown fence (ADR-0015, source panel amendment; grilling
// record, Source panel Q6, Q7, Q21, Q22). No DOM: source.js draws, and
// `node --test 'site/*.test.js'` tests this file (source-core.test.js).
// Lines are numbered from 1, as in the citations of ids.json; a range is [first, last].
(function (root) {
  "use strict";

  // ---- The three implementations, listed once (Site for grading, Q6, Q15, Q23), in the
  // columns' and panes' order: `key` is the folder and the language the capture names
  // (summary.json's `name`, impl=), `name` the name every page gives it (Ada is
  // "Ada/SPARK", as the pages' prose calls it), `dir` the folder of its runs under runs/
  // (capture.py's Language.out): Ada's runs stay at the top, where the player reads them.
  const IMPLEMENTATIONS = [
    { key: "ada", name: "Ada/SPARK", dir: "" },
    { key: "java", name: "Java", dir: "java/" },
    { key: "rust", name: "Rust", dir: "rust/" },
  ];

  // The three controllers, in the controller panel's order (Site for grading, Q16), said
  // once: the log's In(X, …) and Out(X, …) and SPEC.md's "state XController {" name them.
  const CONTROLLERS = ["Road", "Span", "River"];
  const WHO = CONTROLLERS.join("|");

  const OPEN = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/;
  const CLOSE = /^ {0,3}(`{3,}|~{3,})\s*$/;

  // The fence opened on line i (0-based) as { end, closed, lang }, end being the closing
  // line (0-based, or the last line when it is never closed); null if none opens there.
  function fenceAt(lines, i) {
    const open = OPEN.exec(lines[i]);
    if (!open) return null;
    const mark = open[1];
    for (let j = i + 1; j < lines.length; j++) {
      const close = CLOSE.exec(lines[j]);
      if (close && close[1][0] === mark[0] && close[1].length >= mark.length) return { end: j, closed: true, lang: open[2].toLowerCase() };
    }
    return { end: lines.length - 1, closed: false, lang: open[2].toLowerCase() };
  }

  // Blank-line-bounded blocks; a fence is always one block, blank lines inside it included.
  function blocks(lines) {
    const out = [];
    let start = -1;
    for (let i = 0; i < lines.length; i++) {
      const fence = fenceAt(lines, i);
      if (fence || lines[i].trim() !== "") {
        if (start < 0) start = i;
        if (fence) i = fence.end;
        continue;
      }
      if (start >= 0) out.push([start + 1, i]);
      start = -1;
    }
    if (start >= 0) out.push([start + 1, lines.length]);
    return out;
  }

  // The block that holds line n; a blank line between blocks is its own block.
  function blockAt(lines, n) {
    n = Math.max(1, Math.min(lines.length, n));
    return blocks(lines).find(([a, b]) => a <= n && n <= b) || [n, n];
  }

  // Runs of lines to colour with one grammar each. In Markdown, each fence body
  // gets its fence's language ("" when it names none); its delimiters stay Markdown.
  function segments(lines, lang) {
    if (lang !== "markdown") return [{ lang, start: 1, end: lines.length }];
    const out = [];
    let start = 1;
    for (let i = 0; i < lines.length; i++) {
      const fence = fenceAt(lines, i);
      if (!fence) continue;
      const bodyEnd = fence.closed ? fence.end : fence.end + 1;  // 1-based last body line
      out.push({ lang: "markdown", start, end: i + 1 });
      if (bodyEnd > i + 1) out.push({ lang: fence.lang, start: i + 2, end: bodyEnd });
      start = bodyEnd + 1;
      i = fence.end;
    }
    if (start <= lines.length) out.push({ lang: "markdown", start, end: lines.length });
    return out;
  }

  const EXTENSIONS = { ads: "ada", adb: "ada", java: "java", rs: "rust", md: "markdown", tla: "tla" };

  function language(path) {
    if (path.endsWith(".expected.txt")) return "expected";  // the site's grammar (player traceability, Q10)
    const dot = path.lastIndexOf(".");
    return dot < 0 ? "" : EXTENSIONS[path.slice(dot + 1).toLowerCase()] || "";
  }

  // The drawer's state, { tabs: [{ path, line, view }], active }, as kept in the hash
  // (view "s" being the trace page's side-by-side tab of the id in `path`, line 1)
  // and in localStorage: "src=<path>:<line>:<r|c|s>;…&tab=<i>" (Source panel Q14, Q19).
  // A path is percent-encoded but for "/", so ":", ";" and "&" in it cannot split it.
  function encodeState(state) {
    if (!state.tabs.length) return "";
    const tab = (t) => encodeURIComponent(t.path).replace(/%2F/g, "/") + ":" + t.line + ":" + t.view;
    return "src=" + state.tabs.map(tab).join(";") + "&tab=" + state.active;
  }

  // One "<path>:<line>:<r|c|s>" entry as a tab, or null when it is malformed.
  function decodeTab(text) {
    const m = /^([^:]+):([1-9]\d*):([rcs])$/.exec(text);
    if (!m) return null;
    try {
      return { path: decodeURIComponent(m[1]), line: Number(m[2]), view: m[3] };
    } catch (e) {
      if (e instanceof URIError) return null;  // a bad %-escape is a malformed entry
      throw e;
    }
  }

  // The hash's "key=value&…" fields, in order, as a Map; an empty field is dropped.
  function hashFields(text) {
    return new Map(text.split("&").filter((f) => f !== "").map((f) => {
      const eq = f.indexOf("=");
      return eq < 0 ? [f, ""] : [f.slice(0, eq), f.slice(eq + 1)];
    }));
  }

  // The player's step in the hash ("step=<n>", player traceability Q5), or null.
  function stepOf(text) {
    const step = hashFields(text).get("step");
    return /^\d+$/.test(step) ? Number(step) : null;
  }

  // The hash text with its fields set to `updates`, the others kept in place; a null
  // value removes its field.
  function withFields(text, updates) {
    const fields = hashFields(text);
    for (const [k, v] of Object.entries(updates)) {
      if (v === null) fields.delete(k);
      else fields.set(k, v);
    }
    return [...fields].map(([k, v]) => k + "=" + v).join("&");
  }

  // The hash text with step n in it; step 0, the bridge at rest, needs no field.
  const withStep = (text, n) => withFields(text, { step: n > 0 ? String(n) : null });

  // The hash text with the drawer's src= and tab= replaced by `state`'s, other fields
  // (the player's step) kept; a closed drawer removes both.
  const withState = (text, state) => withFields(text, Object.assign({ src: null, tab: null },
    Object.fromEntries(hashFields(encodeState(state)))));

  // The state a text holds, its malformed tabs dropped; null when no tab is left.
  function decodeState(text) {
    const fields = hashFields(text);
    const src = fields.get("src");
    if (!src) return null;
    const tab = fields.get("tab");
    const active = /^\d+$/.test(tab) ? Number(tab) : -1;
    return keepTabs({ tabs: src.split(";").map(decodeTab), active }, (t) => t !== null);
  }

  // The state with only the tabs `keep` accepts; the active tab stays active if kept,
  // otherwise the first tab is. Null when no tab is left (Source panel Q18).
  function keepTabs(state, keep) {
    const tabs = [];
    let active = 0;
    state.tabs.forEach((t, i) => {
      if (!keep(t)) return;
      if (i === state.active) active = tabs.length;
      tabs.push(t);
    });
    return tabs.length ? { tabs, active } : null;
  }

  // The localStorage key of a page (Source panel Q18): "model" or "trace"; the player
  // saves none (Site for grading, Q13).
  const storageKey = (page) => "src:" + page;

  // The drawer's state on load: the hash's when it holds a tab, so a shared link reopens
  // its panel (Q14, Q18, Q19), else the saved text's; a page that saves nothing (saved
  // null: the player, Site for grading Q13) opens it from the hash only. Only the tabs
  // keep(tab) accepts; null when none is left.
  function startState(hash, saved, keep) {
    const state = decodeState(hash) || (saved === null ? null : decodeState(saved));
    return state && keepTabs(state, keep);
  }

  // The rendered view (Source panel Q5, Q11, Q20). marked's lexer splits a file into
  // top-level tokens whose raw texts, joined, are the file; each token's source range
  // is the lines its raw text covers, trailing blank lines left out. A token of blank
  // lines only (a "space") gets null.
  function tokenRanges(raws) {
    let line = 1;
    return raws.map((raw) => {
      const start = line;
      line += raw.split("\n").length - 1;
      const body = raw.trimEnd();
      return body ? [start, start + body.split("\n").length - 1] : null;
    });
  }

  // The index of the token whose range holds line n; on a blank line, the next block;
  // past the last block, the last one; -1 when there is no block at all.
  function tokenAt(ranges, n) {
    let last = -1;
    for (let i = 0; i < ranges.length; i++) {
      if (!ranges[i]) continue;
      if (n <= ranges[i][1]) return i;
      last = i;
    }
    return last;
  }

  // The row (0 the header) that line n of a table at [a, b] draws: the header and
  // delimiter lines draw the header row, each later line one body row.
  const tableRow = ([a], n) => Math.max(0, n - a - 1);

  // A new tab's view: the one asked for if the file has it ("r" exists for Markdown
  // only; "s", an id side by side, is asked for only by the trace page), else rendered
  // for SPEC.md and TEST.md and code for the rest (Q5).
  function initialView(path, view) {
    const md = language(path) === "markdown";
    if (view === "c" || view === "s" || (view === "r" && md)) return view;
    return md && (path === "SPEC.md" || path === "TEST.md") ? "r" : "c";
  }

  // The line of TEST.md's scenario table that holds scenario `name` (s1_main is row
  // "| S1 |"), or null (player traceability, Q10).
  function testRow(lines, name) {
    const m = /^s(\d+)_/.exec(name);
    const i = m ? lines.findIndex((l) => l.startsWith("| S" + m[1] + " |")) : -1;
    return i < 0 ? null : i + 1;
  }

  // Whether the model capture ships `path` in runs/model/src/: the module and the demo
  // modules, as site/capture_model.py's sources() lists them (issue #223).
  const modelShips = (path) => path === "model/LiftBridge.tla" || /^model\/demos\/[^/]+\.tla$/.test(path);

  // Why a tab's file did not load, given the page's location.protocol: from file://
  // the page can fetch nothing; served, the capture lacks this file.
  function missingText(path, error, protocol) {
    return "Could not load " + path + " (" + error + "). " + (protocol === "file:"
      ? "A page opened from file:// cannot read the captured sources; serve the site with python3 site/serve.py."
      : "The capture does not include this file.");
  }

  // An id's locations in ids.json (`where`), ranked for its chip (player traceability,
  // Q8, Q11, Q12; site for grading, Q8), by ids.json's `kinds` ({key, label, language},
  // in order: SPEC.md, the model, then Ada's, Java's and Rust's tags, as site/capture.py's
  // KINDS lists them): `groups` as [label, [[path, line], …], unit], language by
  // language, each language's precise locations grouped by kind (a SPEC.md row being
  // precise), then its unit-level ones in one "<language>, unit-level" row (unit true);
  // `first` the location the chip opens, the first precise one, else the first
  // unit-level one, else null. Nothing is dropped; with no ids.json (no kinds), nothing
  // is found.
  function idLocations(where, kinds = []) {
    const groups = [];
    let firstUnit = null;
    for (const language of new Set(kinds.map((k) => k.language))) {
      const units = [];
      for (const { key, label } of kinds.filter((k) => k.language === language)) {
        const precise = [];
        for (const [path, n, level] of (where && where[key]) || []) (level === "unit" ? units : precise).push([path, n]);
        if (precise.length) groups.push([label, precise, false]);
      }
      if (units.length) groups.push([language + ", unit-level", units, true]);
      firstUnit = firstUnit || units[0] || null;
    }
    const precise = groups.find(([, , unit]) => !unit);
    return { first: precise ? precise[1][0] : firstUnit, groups };
  }

  // An id's code in the three implementations, side by side in the drawer (Site for
  // grading, Q6 "their code per transition", Q15): one pane per language, Ada, Java then
  // Rust, at its code (ids.json's kind keyed by the language, ada, java or rust), precise
  // before unit-level; only a language with no code location opens its proof or tests,
  // idLocations' `first` among its other kinds. `name` is the language's name on the
  // pages (languageName), `label` the row the location comes from ("Java, unit-level",
  // "JUnit"); path and line null when the language cites the id nowhere. No pane is dropped.
  // `language` is capture.py's Language.label ("Ada"), which ids.json's kinds name it by.
  function sideBySide(where, kinds) {
    return IMPLEMENTATIONS.map(({ key, name }) => {
      const language = key[0].toUpperCase() + key.slice(1);
      const own = kinds.filter((k) => k.language === language);
      const code = idLocations(where, own.filter((k) => k.key === key));
      const { first, groups } = code.first ? code : idLocations(where, own);
      const group = groups.find(([, list]) => list.includes(first));
      const [path, line] = first || [null, null];
      return { language, name, label: group ? group[0] : null, path, line };
    });
  }

  // The paths ids.json's `ids` cite: exactly the files runs/src/ holds, so a drawer tab
  // for any other file is dropped.
  const capturedPaths = (ids) => new Set(Object.values(ids).flatMap((w) => Object.values(w).flat().map(([path]) => path)));

  // Which restored drawer tabs the trace page keeps: a file tab whose file runs/src/
  // holds (capturedPaths), a side-by-side tab ("s") whose id the page lists (traceRows).
  function traceKeep(index) {
    const captured = capturedPaths(index.ids);
    return (tab) => (tab.view === "s" ? Object.hasOwn(index.ids, tab.path) || Object.hasOwn(index.lines, tab.path) : captured.has(tab.path));
  }

  // The run label of a captured log file: "run3" for "<name>.run3.actual.txt", "" for
  // "<name>.actual.txt", the label the player's run picker shows. `file` must be one of
  // scenario `name`'s run files, as capture.py names them.
  const runLabel = (name, file) => file.slice(name.length + 1).replace(/\.?actual\.txt$/, "");

  // The implementation the player plays when impl= names none: Ada's, the player's own
  // (Site for grading, Q15).
  const DEFAULT_IMPLEMENTATION = IMPLEMENTATIONS[0].key;

  // The three implementations in the columns' order, each with the folder of its runs
  // under runs/ (`dir`): the one summary.json lists, null if it lists none for it; with
  // no summary.json, the folder capture.py writes (Language.out). Each is titled with its
  // shared name.
  function implementations(summary) {
    const listed = summary ? new Map(summary.implementations.map((i) => [i.name, i.dir])) : null;
    return IMPLEMENTATIONS.map(({ key, name, dir }) => ({
      name: key, title: name, dir: listed ? (listed.has(key) ? listed.get(key) : null) : dir,
    }));
  }

  // The player at scenario `name`, the run logged in `file`, and step n, the log's
  // line n (player traceability, Q3, Q5), no step when n is null; log= names a run only
  // when there are several, and none when `file` is null (the page opens the first, as
  // the pickers want). `impl` ("java" or "rust") names the implementation whose run it
  // is with impl=; Ada's, the default, goes without it (Site for grading, Q14, Q15).
  function playerHref(name, file, n, impl) {
    const log = file ? runLabel(name, file) : "";
    return "player.html?run=" + encodeURIComponent(name) +
      (impl && impl !== DEFAULT_IMPLEMENTATION ? "&impl=" + encodeURIComponent(impl) : "") +
      (log ? "&log=" + encodeURIComponent(log) : "") + (n === null || n === undefined ? "" : "#step=" + n);
  }

  // The compare page at scenario `name`, at the run logged in `file` when there are
  // several, the player's "Compare languages" (Site for grading, Q15).
  function compareHref(name, file) {
    const log = runLabel(name, file);
    return "compare.html?run=" + encodeURIComponent(name) + (log ? "&log=" + encodeURIComponent(log) : "");
  }

  // The name a query parameter asks for among the captured `names`: `otherwise` when it
  // is missing or empty, null when it names none of them (Site for grading, Q14).
  const askedOf = (names, asked, otherwise) => (asked ? (names.includes(asked) ? asked : null) : otherwise);

  // The scenario the player shows for run=`asked` among the captured `names`: the first
  // when run= is missing or empty, null when it names none of them (Site for grading, Q14).
  const runOf = (names, asked) => askedOf(names, asked, names[0] || null);

  // The implementation the player plays for impl=`asked` among the captured `names`:
  // the default, Ada's, when impl= is missing or empty, null when it names none of
  // them, as an unknown run= (Site for grading, Q14, Q15).
  const implOf = (names, asked) => askedOf(names, asked, DEFAULT_IMPLEMENTATION);

  // The step of run `to` that the implementation picker keeps for step n of run `from`,
  // two languages' runs of one scenario (Site for grading, Q15): the rest stays the rest;
  // a line that matched an expected line goes to the line of `to` that matched the same
  // one, as the compare page lines them up; any other line (in a ... gap, an expected
  // line `to` never matched, as when the runs matched different alternatives, or a run
  // with no expected log) keeps its number, at most the last line of `to`.
  function stepIn(from, to, n) {
    const e = n > 0 && (from.expected || [])[n - 1];
    const same = e && !e.gap ? (to.expected || []).findIndex((t) => t && !t.gap && t.line === e.line) : -1;
    return same >= 0 ? same + 1 : Math.min(n, to.lines.length);
  }

  // The index of the run labelled `log` among a scenario's run files; the first run when
  // none is (a missing or stale log=).
  const runIndex = (files, name, log) => Math.max(0, files.findIndex((f) => runLabel(name, f) === log));

  // The ids of the trace page's rows: every indexed id, and any id only a scenario line names.
  const traceIds = (index) => [...new Set(Object.keys(index.ids).concat(Object.keys(index.lines)))];

  // The trace page's rows (player traceability, Q3): every id of ids.json, in its order,
  // then any id only a scenario line exercises; each with a location cell per kind, as
  // ids.json's `kinds` names and orders them (SPEC.md, TLA+, then Ada's, Java's and
  // Rust's), every location kept with its level, and its scenario lines. The page judges
  // no gap.
  function traceRows(index) {
    return traceIds(index).map((id) => ({
      id,
      cells: index.kinds.map(({ key, label }) => [label, ((index.ids[id] || {})[key]) || []]),
      lines: index.lines[id] || [],
    }));
  }

  // A scenario's `Verifies:` ids, as capture.py expanded them (`verifies_ids`), grouped
  // by kind in SPEC.md's order for the run header's chips (player traceability, Q4, Q15);
  // `range` is the text of the range ("P1 to P5") in the list as written that an id came
  // from, else null. The page expands nothing: it only finds each range's text.
  const ID_KINDS = [["J", "Journeys"], ["A", "Alternative flows"], ["E", "Exception flows"], ["P", "Properties"],
    ["C", "Constraints"], ["AS", "Assumptions"], ["X", "Exclusions"], ["T", "Transitions"], ["D", "Decisions"],
    ["S", "Scenarios"], ["M", "State machines"]];
  // An id's kind, its letters before the number: "AS" for AS2, "T" for T12, so the run
  // header's groups, the coverage counts and the landing page's totals sort ids alike (Q10).
  const kindOf = (id) => /^(AS|[A-Z])/.exec(id)[1];
  function verifiesGroups(text, ids) {
    const ranges = new Map();
    for (const m of text.matchAll(/\b(AS|[A-Z])(\d+) to \1(\d+)\b/g)) {
      for (let n = Number(m[2]); n <= Number(m[3]); n++) if (!ranges.has(m[1] + n)) ranges.set(m[1] + n, m[0]);
    }
    return ID_KINDS.map(([kind, label]) => [label, ids.filter((id) => kindOf(id) === kind).map((id) => ({ id, range: ranges.get(id) || null }))])
      .filter(([, list]) => list.length);
  }

  // How many ids of each kind a captured scenario line exercises, out of all its ids:
  // [{ kind, label, exercised, total }], a kind with no id left out (Site for grading, Q10:
  // "Transitions: 33 of 35 exercised by a scenario line"). Only the kinds a scenario line
  // can carry are counted, transitions, properties and decisions, in that order; the
  // others stay listed on the trace page, uncounted. The ids are those of the trace page's
  // rows (traceIds, as traceRows), so the landing page and the trace page, which both
  // count with this function, always agree; an id with no line stays counted.
  //
  // Each count also says, of the ids no line exercises, how many a unit test, a SPARK
  // proof or a TLA+ action verifies (`verified`), and why the kind has such ids (`reason`,
  // its source's text and link at the captured commit; null when every id is exercised)
  // (site coverage gaps, Q3 to Q7). An Implements: tag does not verify: citing an id does
  // not check it (Q7).
  const COUNTED_KINDS = ["T", "P", "D"];
  const TEST_MD = "TEST.md#";
  const CRITERIA = TEST_MD + "1-criteria";
  const REASONS = {
    T: { text: "Sub-message races are left out of the scenarios, for unit tests and TLC", source: "TEST.md, criterion 1", path: CRITERIA },
    P: { text: "The safety properties are checked over each whole log", source: "safetycheck, TEST.md section 3.2",
      path: TEST_MD + "32-safety-over-the-whole-log-formal-model-checking-and-the-one-checking-step" },
    D: { text: "Most decisions are design choices that no log line shows", source: "TEST.md, criterion 4's design-conformance review", path: CRITERIA },
  };
  // The location kinds of ids.json that verify an id: TLA+ actions, SPARK proofs and the
  // unit tests of the three languages (Q7).
  const VERIFYING = ["tla", "proof", "aunit", "junit", "rust_test"];
  const isVerified = (index, id) => VERIFYING.some((key) => (((index.ids[id] || {})[key]) || []).length);
  function coverageCounts(index) {
    const ids = traceIds(index);
    const labels = new Map(ID_KINDS);
    return COUNTED_KINDS.map((kind) => {
      const label = labels.get(kind);
      const own = ids.filter((id) => kindOf(id) === kind);
      const gaps = own.filter((id) => !(index.lines[id] || []).length);
      const { text, source, path } = REASONS[kind];
      return { kind, label, exercised: own.length - gaps.length, total: own.length,
        verified: gaps.filter((id) => isVerified(index, id)).length,
        reason: gaps.length ? { text, source, href: (index.base || "") + path } : null };
    }).filter((c) => c.total);
  }

  // An id's verifying locations, as the trace page points to them for an id no line
  // exercises (site coverage gaps, Q6): [label, locations] per verifying kind, in ids.json's
  // order, the empty ones left out.
  const verifiedBy = (index, id) => index.kinds.filter(({ key }) => VERIFYING.includes(key))
    .map(({ key, label }) => [label, ((index.ids[id] || {})[key]) || []]).filter(([, list]) => list.length);

  // The second count of a kind's coverage (site coverage gaps, Q6): "" when every id is
  // exercised.
  function verifiedPart({ exercised, total, verified }) {
    const other = total - exercised, by = " verified by a unit test, a proof or the TLA+ model";
    if (!other) return "";
    if (verified === other) return "; the other " + other + by;
    if (!verified) return "; the other " + other + " verified by no unit test, proof or TLA+ model";
    return "; of the other " + other + ", " + verified + by;
  }

  // A kind's coverage as one sentence ({ label, exercised, total, verified }, as
  // coverageCounts gives it), for the landing page's Tests stop and coverage list and the
  // trace page's counts alike (Site for grading, Q10; site coverage gaps, Q5, Q6); its
  // parts are the label, the count and the rest, so the trace page can set the count apart.
  const coverageParts = (c) => [c.label + ": ", c.exercised + " of " + c.total, " exercised by a scenario line" + verifiedPart(c)];
  const coverageLine = (c) => coverageParts(c).join("");

  // The size, in the drawing's units, of a label that renders at px pixels when the
  // drawing's viewBox (view) is drawn in its rendered box, scaled to fit as SVG does
  // (player traceability, Q14); px itself while the drawing is not laid out.
  function labelSize(box, view, px = 11) {
    const scale = Math.min(box.width / view.width, box.height / view.height);
    return scale > 0 ? px / scale : px;
  }

  // How long Play waits for a gap of gapMs between two captured lines at speed (1, 4 or
  // 16): the gap at that speed, but at most 3 s, labelled "+N s" with the run time the
  // shortening skips, rounded, but at least 1 so that a shortened gap never says "+0 s", else ""
  // (player traceability, Q6).
  const MAX_WAIT_MS = 3000;
  function playDelay(gapMs, speed) {
    const wait = gapMs / speed;
    if (wait <= MAX_WAIT_MS) return { wait, label: "" };
    return { wait: MAX_WAIT_MS, label: "+" + Math.max(1, Math.round((gapMs - MAX_WAIT_MS * speed) / 1000)) + " s" };
  }

  // Each controller's running timer at every step of a run (step 0 is the rest, then one
  // step per captured [ms, line]), derived from the log lines only (player traceability,
  // Q7; SPEC.md D15): from Out(X, StartTimer(n)), which replaces any running one, to
  // Out(X, StopTimer) or the expiry line In(X, Timeout). A step maps each controller with
  // a timer to { length, left }, left being the time to its deadline from the captured ms
  // (never below 0); the step that ends it adds ended: "stopped" or "expired".
  const TIMER_LINE = new RegExp("^(?:In|Out)\\((?<who>" + WHO + "), (?<what>StartTimer\\((?<length>\\d+)\\)|StopTimer|Timeout)\\)$");
  function runningTimers(lines) {
    const started = {}, out = [{}];
    for (const [ms, line] of lines) {
      const m = TIMER_LINE.exec(line);
      const timer = m && m.groups;
      if (timer && timer.length) started[timer.who] = { ms, length: Number(timer.length) };
      const step = {};
      for (const [who, t] of Object.entries(started)) step[who] = { length: t.length, left: Math.max(0, t.ms + t.length - ms) };
      if (timer && !timer.length && started[timer.who]) {
        step[timer.who].ended = timer.what === "StopTimer" ? "stopped" : "expired";
        delete started[timer.who];
      }
      out.push(step);
    }
    return out;
  }

  // An expected line's narration (its comment) as the scene's sentence, or null when it
  // says nothing: only ids (capture.py's ID), constants (BARRIER_TIME), times ("71 s")
  // and punctuation. The player then says the generated sentence, the ids still shown
  // as chips (Site for grading, Q12). Its id kinds repeat site/capture.py's `ID`:
  // change both together.
  const SILENT = /\b(?:(?:AS|[JAEPCXTDSM])\d+|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+|\d+(?:\.\d+)?\s*m?s)\b|[\s;:,.()]/g;
  const narration = (text) => (text && text.replace(SILENT, "") ? text : null);

  // A captured line's time from its run's start, in seconds to the tenth ("10.1 s"), as
  // the player's clock and the compare page show it (Site for grading, Q15, Q17); bounds
  // and measured times are said in it too.
  const seconds = (ms) => (ms / 1000).toFixed(1) + " s";

  // An expected line's bound (capture.py's { kind, ms, of }): "within 30.0 s of t1".
  const boundText = (b) => b.kind + " " + seconds(b.ms) + " of " + b.of;

  // The short marker of a log row's expected line (capture.py's matched_lines entry),
  // shown in line on every row but the current one (Site for grading, Q21): "gap" for a
  // line in a `...` gap, else its label, then each bound with a ✓. An entry exists only
  // when tracecheck matched the run, so every bound held: the ✓ is the capture's
  // verdict, not a recheck. Each part is { kind: "label" | "bound" | "gap", text }.
  function rowMarker(e) {
    if (!e) return [];
    if (e.gap) return [{ kind: "gap", text: "gap" }];
    const parts = e.label ? [{ kind: "label", text: e.label }] : [];
    for (const b of e.bounds) parts.push({ kind: "bound", text: boundText(b) + " ✓" });
    return parts;
  }

  // A run's verdicts as capture.py recorded them ({ tracecheck: { matched }, safetycheck:
  // [violation] }), said once for both pages. `text` is the compare page's column header
  // (Site for grading, Q6, Q15): "passes", or "fails" and the checks it fails; then, when
  // the run matched one of the expected log's several `alternatives`, "alternative n of N".
  // `checks` are the player's pills, one per check: `short` so that its header stays one
  // line (Q17, Q18), `long` its tooltip. A run with no tracecheck verdict (a live run has
  // no expected log) is judged by safetycheck alone.
  function runVerdict(run, alternatives) {
    const violations = run.safetycheck.length, safe = !violations;
    const checks = [];
    if (run.tracecheck) {
      const matched = run.tracecheck.matched, of = alternatives > 1 ? " " + matched + " of " + alternatives : "";
      checks.push(matched
        ? { pass: true, short: "tracecheck ✓" + of, long: "tracecheck: matches" + (of && " alternative" + of) }
        : { pass: false, short: "tracecheck ✗", long: "tracecheck: fails" });
    }
    checks.push(safe
      ? { pass: true, short: "safetycheck ✓", long: "safetycheck: safe" }
      : { pass: false, short: "safetycheck ✗ " + violations, long: "safetycheck: " + violations + " violation(s)" });
    if (!run.tracecheck) return { pass: safe, text: (safe ? "passes" : "fails") + " safetycheck", checks };
    const traced = checks[0].pass;
    const failed = [traced ? "" : "tracecheck", safe ? "" : "safetycheck"].filter(Boolean);
    const which = traced && alternatives > 1 ? " · alternative " + run.tracecheck.matched + " of " + alternatives : "";
    return { pass: !failed.length, text: (failed.length ? "fails " + failed.join(" and ") : "passes") + which, checks };
  }

  // ---- The controller panel (Site for grading, Q3, Q11, Q16): SPEC.md's state machines
  // M1 to M3 as its Mermaid source says them, and which edge or state a line's Tn lights.
  // A display rule read from SPEC.md's edges: the player still decides nothing.

  // SPEC.md's three controller diagrams, { Road, River, Span }, each the Mermaid source
  // of the fence that holds "state <X>Controller {", exactly as written.
  const MACHINE = new RegExp("^\\s*state (" + WHO + ")Controller \\{", "m");
  function stateMachines(spec) {
    const lines = spec.split("\n"), found = {};
    for (let i = 0; i < lines.length; i++) {
      const f = fenceAt(lines, i);
      if (!f) continue;
      const body = lines.slice(i + 1, f.end).join("\n");
      const m = f.lang === "mermaid" && MACHINE.exec(body);
      if (m) found[m[1]] = body;
      i = f.end;
    }
    return found;
  }

  // An arrow "A --> B" with its label, an internal transition "A : <label>" and a choice
  // "state c <<choice>>", as stateDiagram-v2 writes them; mermaid draws the arrows as
  // edge0, edge1, … in the source's order.
  const ARROW = /^\s*(\S+)\s*-->\s*([^\s:]+)\s*(?::\s*(.*))?$/;
  const INSIDE = /^\s*(\w+)\s+:\s*(.*)$/;
  const CHOICE = /^\s*state (\S+) <<choice>>/;
  // A label that starts with a transition's id. SPEC.md, section 3.3: an arrow into a
  // choice carries the event instead, and the arrows out of it carry the ids.
  const carriesId = (label) => label !== undefined && /^T\d+(\s|$)/.test(label);

  // A diagram's arrows, { edge, from, to, label }, edge the arrow's index in the source.
  function arrows(source) {
    const out = [];
    for (const line of source.split("\n")) {
      const a = ARROW.exec(line);
      if (a) out.push({ edge: out.length, from: a[1], to: a[2], label: a[3] });
    }
    return out;
  }

  // Where `tn` is in a diagram's source: { kind: "edge", edge, from, to } for the arrow
  // whose label starts with it (edge its index among the arrows), { kind: "internal",
  // states } for the boxes that hold it as text, in the source's order; null when the
  // diagram does not have it.
  function transitionOf(source, tn) {
    const starts = (label) => label !== undefined && label.split(/\s/)[0] === tn;
    const a = arrows(source).find((x) => starts(x.label));
    if (a) return { tn, kind: "edge", edge: a.edge, from: a.from, to: a.to };
    const states = [];
    for (const line of source.split("\n")) {
      const s = !ARROW.test(line) && INSIDE.exec(line);
      if (s && starts(s[2]) && !states.includes(s[1])) states.push(s[1]);
    }
    return states.length ? { tn, kind: "internal", states } : null;
  }

  // The controller a log line is In or Out of ("Road", "River" or "Span"), or null.
  const ACTOR = new RegExp("^(?:In|Out)\\((" + WHO + "), ");
  function actorOf(line) {
    const m = ACTOR.exec(line);
    return m ? m[1] : null;
  }

  // What each diagram shows at every step of a run (step 0 the rest, then one per
  // captured line; Site for grading, Q11, Q16): `actor`, the controller the line is In or
  // Out of, and per controller { lit, choice, edges, boxes, labels, said }. A line's Tn,
  // in the diagram that has it, highlights its edge (edges, as transitionOf numbers
  // them) and, when the edge leaves a choice, the arrow that carries the event into that
  // choice (SPEC.md, section 3.3); an internal one highlights the lit state's box, or
  // every box that has it when the lit state has not. labels says each Tn in the line's
  // order ("T4: Closing → released → Closed", "T1 inside Open"). The target of that
  // controller's last Tn stays lit, its initial state ([*] -->) at rest. When the lit
  // state is a choice (T12 or T20 into boatWaits), choice lists the ways on that SPEC.md's
  // arrows out of it give ("T24 [waiting]"); otherwise it is null. said is the step of the
  // controller's last line, 0 before its first. `machines` is stateMachines' result, `ids`
  // each line's ids (capture.py's). The player still decides nothing.
  function machineSteps(machines, lines, ids) {
    return litSteps(machines, lines.map(([, line], i) => ({ actor: actorOf(line), ids: ids[i] || [] })));
  }

  // The same views for a TLA+ trace (Site for grading, Q22): step 0 its Init, then one per
  // action, its Tn and its controller read from the action's name (actionIds, actionActor).
  function modelSteps(machines, steps) {
    return litSteps(machines, steps.slice(1).map(({ action }) => ({ actor: actionActor(machines, action), ids: actionIds(action) })));
  }

  // machineSteps' views for `moves`, one { actor, ids } per step after the rest.
  function litSteps(machines, moves) {
    const names = Object.keys(machines);
    const drawn = {}, lit = {}, said = {};
    for (const who of names) {
      const source = machines[who], all = arrows(source);
      const choices = new Set(source.split("\n").map((l) => CHOICE.exec(l)).filter(Boolean).map((m) => m[1]));
      drawn[who] = {
        into: (state) => choices.has(state) ? all.filter((a) => a.to === state && !carriesId(a.label)) : [],
        ways: (state) => choices.has(state)
          ? all.filter((a) => a.from === state).map((a) => (a.label || "").split(" /")[0].trim())
          : null,
      };
      const start = all.find((a) => a.from === "[*]");
      lit[who] = start ? start.to : null;
      said[who] = 0;
    }
    const step = (actor, shown) => {
      const s = { actor };
      for (const who of names) {
        s[who] = { edges: [], boxes: [], labels: [], ...shown[who], lit: lit[who], choice: drawn[who].ways(lit[who]), said: said[who] };
      }
      return s;
    };
    const steps = [step(null, {})];
    moves.forEach(({ actor, ids }, i) => {
      const shown = {};
      for (const id of ids) {
        for (const who of names) {
          const t = transitionOf(machines[who], id);
          if (!t) continue;
          const s = shown[who] || (shown[who] = { edges: [], boxes: [], labels: [] });
          if (t.kind === "edge") {
            const into = drawn[who].into(t.from);
            for (const e of into.map((a) => a.edge).concat(t.edge)) if (!s.edges.includes(e)) s.edges.push(e);
            const via = into.length ? [into.map((a) => a.from).join(" or ")] : [];
            s.labels.push(id + ": " + via.concat(t.from, t.to).join(" → "));
            lit[who] = t.to;
          } else {
            const boxes = t.states.includes(lit[who]) ? [lit[who]] : t.states;
            for (const b of boxes) if (!s.boxes.includes(b)) s.boxes.push(b);
            s.labels.push(id + " inside " + boxes.join(", "));
          }
        }
      }
      if (actor in said) said[actor] = i + 1;
      steps.push(step(actor, shown));
    });
    return steps;
  }

  // ---- A TLA+ trace in the same panel (Site for grading, Q22). model/LiftBridge.tla names
  // each controller action after its transitions, "T<n>[a-z]_…" ("T12_T24_…" for both;
  // T31a to T31c are SPEC.md's one T31): those prefixes are its Tn.
  function actionIds(action) {
    const ids = [];
    let rest = String(action), m;
    while ((m = /^T(\d+)[a-z]?_/.exec(rest))) {
      ids.push("T" + m[1]);
      rest = rest.slice(m[0].length);
    }
    return ids;
  }

  // The controller an action acts for: the one whose diagram has its first Tn, else the one
  // its name starts with (RoadFaultIgnore, a message ignored); null for the hardware's,
  // the environment's (cars, boats) and Init.
  function actionActor(machines, action) {
    const [tn] = actionIds(action);
    if (tn) return Object.keys(machines).find((who) => transitionOf(machines[who], tn)) || null;
    return CONTROLLERS.find((who) => String(action).startsWith(who)) || null;
  }

  // Each tab's model variables (Q22): `own`, the controller's as model/LiftBridge.tla's
  // roadVars, spanVars and riverVars list them, its state first; `hardware`, the fake
  // hardware it alone commands, split out of hwVars. The environment's (envVars, the cars
  // and boats) show in the drawing and the scene's line, as the hardware's positions do too;
  // the ghost log variables (logVars), the invariants' bookkeeping, show nowhere.
  const MODEL_VARS = {
    Road: { own: ["roadCtrl", "clear", "revoked", "roadTimer", "roadInbox"], hardware: ["hwRoadLight", "hwBarriers", "hwRoadInbox"] },
    Span: { own: ["spanCtrl", "requested", "spanTimer", "spanInbox"], hardware: ["hwSpanPos", "hwSpanInbox"] },
    River: { own: ["riverCtrl", "waiting", "confirmed", "riverTimer", "riverInbox"], hardware: ["hwBoatSignal", "hwRiverInbox"] },
  };

  // A value of tlctrace.py's JSON as TLA+ writes it: "Open" quoted, TRUE, <<"Request">>.
  const tlaValue = (x) => (Array.isArray(x) ? "<<" + x.map(tlaValue).join(", ") + ">>"
    : typeof x === "boolean" ? (x ? "TRUE" : "FALSE") : typeof x === "string" ? JSON.stringify(x) : String(x));

  // A tab's rows at a step, { own, hardware }, each [{ name, value, changed }], changed
  // when the step's action changed it (never at Init, `before` null).
  function modelRows(who, state, before) {
    const row = (name) => {
      const value = tlaValue(state[name]);
      return { name, value, changed: before !== null && value !== tlaValue(before[name]) };
    };
    return { own: MODEL_VARS[who].own.map(row), hardware: MODEL_VARS[who].hardware.map(row) };
  }

  // What a tab says when the model's own state variable (MODEL_VARS' first) is not the state
  // SPEC.md's diagram lights at step i (Q11: the last Tn's target), as a mutant's broken
  // action makes it; null while they agree. `views` is modelSteps' result, `states` the
  // trace's states, a step named as the player shows it, from 1.
  function offMachine(who, views, states, i) {
    const name = MODEL_VARS[who].own[0];
    const off = (k) => views[k] && views[k][who] && states[k][name] !== views[k][who].lit;
    if (!off(i)) return null;
    let since = i;
    while (since > 0 && off(since - 1)) since--;
    return "model: " + states[i][name] + " — " + (since === i ? "this step leaves SPEC.md's machine" : "off SPEC.md's machine since step " + (since + 1));
  }

  // The panel's tab (Site for grading, Q16): the pinned one while a click pins it, else the
  // acting controller's, else the tab shown, the road controller's at first.
  const panelTab = (pinned, actor, shown) => pinned || actor || shown || "Road";

  // An implementation's name on the pages, from IMPLEMENTATIONS (Site for grading, Q23);
  // a key not in the list is shown as captured.
  const languageName = (key) => (IMPLEMENTATIONS.find((i) => i.key === key) || { name: key }).name;

  const api = {
    IMPLEMENTATIONS, implementations, languageName,
    CONTROLLERS, stateMachines, transitionOf, actorOf, machineSteps, modelSteps, panelTab, actionIds, actionActor, MODEL_VARS, modelRows, offMachine,
    playDelay, runningTimers, narration, rowMarker, seconds, boundText, runVerdict,
    blocks, blockAt, segments, language, encodeState, decodeState, stepOf, withStep, withState, keepTabs, storageKey, startState, modelShips,
    tokenRanges, tokenAt, tableRow, initialView, missingText, testRow, idLocations, sideBySide, runLabel, DEFAULT_IMPLEMENTATION, playerHref, compareHref, runOf, implOf, stepIn, runIndex, traceIds, traceRows, coverageCounts, verifiedBy, coverageParts, coverageLine, kindOf, capturedPaths, traceKeep, verifiesGroups, labelSize,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SourceCore = api;
})(this);
