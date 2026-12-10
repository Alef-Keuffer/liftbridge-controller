// The source panel's pure part: block ranges, line to block, the language of a
// file and of each Markdown fence (ADR-0015, source panel amendment; grilling
// record, Source panel Q6, Q7, Q21, Q22). No DOM: source.js draws, and
// `node --test site/` tests this file (source-core.test.js).
// Lines are numbered from 1, as in the citations of ids.json; a range is [first, last].
(function (root) {
  "use strict";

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

  const EXTENSIONS = { ads: "ada", adb: "ada", md: "markdown", tla: "tla" };

  function language(path) {
    const dot = path.lastIndexOf(".");
    return dot < 0 ? "" : EXTENSIONS[path.slice(dot + 1).toLowerCase()] || "";
  }

  // The drawer's state, { tabs: [{ path, line, view }], active }, as kept in the hash
  // and in localStorage: "src=<path>:<line>:<r|c>;…&tab=<i>" (Source panel Q14, Q19).
  // A path is percent-encoded but for "/", so ":", ";" and "&" in it cannot split it.
  function encodeState(state) {
    if (!state.tabs.length) return "";
    const tab = (t) => encodeURIComponent(t.path).replace(/%2F/g, "/") + ":" + t.line + ":" + t.view;
    return "src=" + state.tabs.map(tab).join(";") + "&tab=" + state.active;
  }

  // One "<path>:<line>:<r|c>" entry as a tab, or null when it is malformed.
  function decodeTab(text) {
    const m = /^([^:]+):([1-9]\d*):([rc])$/.exec(text);
    if (!m) return null;
    try {
      return { path: decodeURIComponent(m[1]), line: Number(m[2]), view: m[3] };
    } catch (e) {
      if (e instanceof URIError) return null;  // a bad %-escape is a malformed entry
      throw e;
    }
  }

  // The state a text holds, its malformed tabs dropped; null when no tab is left.
  function decodeState(text) {
    const fields = new Map(text.split("&").map((f) => {
      const eq = f.indexOf("=");
      return eq < 0 ? [f, ""] : [f.slice(0, eq), f.slice(eq + 1)];
    }));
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

  // The localStorage key of a page and scenario (Source panel Q18): ("player", run),
  // ("player:model", trace) or ("model").
  const storageKey = (page, scenario) => "src:" + page + (scenario === undefined ? "" : ":" + scenario);

  // Whether the model capture ships `path` in runs/model/src/: the module and the demo
  // modules, as site/capture_model.py's sources() lists them (issue #223).
  const modelShips = (path) => path === "model/LiftBridge.tla" || /^model\/demos\/[^/]+\.tla$/.test(path);

  const api = { blocks, blockAt, segments, language, encodeState, decodeState, keepTabs, storageKey, modelShips };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SourceCore = api;
})(this);
