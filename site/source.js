// The source panel: a non-modal drawer on the right, one tab per file, that shows
// a captured source at a cited line (ADR-0015, source panel amendment; grilling
// record, Source panel Q2-Q4, Q6, Q7, Q9, Q13, Q15, Q22, Q23). Its pure part is
// source-core.js; its styles are in site.css (.src-*). highlight.js is optional:
// without it the code shows uncoloured.
//
//   const drawer = SourceDrawer.create({
//     fetchText: (path) => Promise<string>,   // the captured file, rejects when it cannot load
//     permalink: (path, line) => url,         // the pinned GitHub permalink
//     onChange: (state) => {},                // optional, after every open, switch and close
//     panes: (id) => [{ language, name, label, path, line }],  // optional, SourceCore.sideBySide's panes
//   });
//   drawer.open(path, line, view);  // opens or switches to path's tab and moves the highlight;
//                                   // view (optional) only sets a new tab's view
//   drawer.link(a, path, line);  // a plain click on a opens path at line; a modified one follows a.href
//   drawer.sideBySide(id);   // opens or switches to id's tab: its panes' files, in columns when
//                            // the drawer is wide enough, else one above the other
//   drawer.close(index);      // closes a tab; closing the last closes the drawer
//   drawer.state();           // { tabs: [{ path, line, view }], active }, active -1 when closed
//   drawer.persist(key, keep);  // restores the state from the hash, else localStorage[key],
//                               // keeping the tabs keep(tab) accepts, then saves every change;
//                               // key null: the hash only (the player, Site for grading Q13)
//   SourceDrawer.mermaid();   // mermaid, loaded once from cdnjs and set up (a Promise)
//   SourceDrawer.el(tag, cls, text);  // a new element, its class and text optional; the
//                                     // player and the controller panel use it too
//
// Each tab has a view: code, "c", or, for Markdown, rendered, "r" (Q5); the header's
// toggle switches them. A side-by-side tab, "s", shows an id's code in Ada, Java and
// Rust (Site for grading, Q6, Q15): one pane per language, each at its location, with
// its own scroll, band and GitHub link. SourceDrawer.views maps a view's letter to
// { name(tab), title(tab), draw(tab, ui) }: the tab's label and tooltip in the strip, and
// what draws its head and body (ui: { body, where, github, viewSlot, permalink, redraw }).
// marked, and mermaid when a rendered tab holds a diagram, load from cdnjs on first use
// (Q5, Q12, Q20).
(function (root) {
  "use strict";
  const core = root.SourceCore;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  const escape = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

  // TLA+ and mermaid have no highlight.js grammar; these small ones colour their
  // keywords, comments, strings and numbers only (Source panel Q4).
  function tla(hljs) {
    return {
      name: "TLA+",
      keywords: {
        keyword: "MODULE EXTENDS CONSTANT CONSTANTS VARIABLE VARIABLES ASSUME ASSUMPTION AXIOM THEOREM " +
          "LEMMA PROOF BY QED LET IN IF THEN ELSE CASE OTHER CHOOSE EXCEPT UNCHANGED ENABLED SUBSET " +
          "UNION DOMAIN LOCAL INSTANCE WITH LAMBDA RECURSIVE",
        literal: "TRUE FALSE BOOLEAN",
      },
      contains: [
        hljs.COMMENT("\\\\\\*", "$"),
        hljs.COMMENT("\\(\\*", "\\*\\)", { contains: ["self"] }),
        hljs.QUOTE_STRING_MODE,
        hljs.C_NUMBER_MODE,
        { className: "meta", begin: /^-{4,}.*$|^={4,}\s*$/ },
        { className: "built_in", begin: /\b[WS]F_/ },
        { className: "operator", begin: /\/\\|\\\/|=>|<=>|~>|\[\]|<>|'|\\in\b|\\notin\b|\\A\b|\\E\b|\\X\b|\\cup\b|\\cap\b|\\subseteq\b/ },
      ],
    };
  }

  function mermaid(hljs) {
    return {
      name: "Mermaid",
      keywords: {
        keyword: "graph flowchart stateDiagram stateDiagram-v2 sequenceDiagram classDiagram erDiagram " +
          "state participant actor note over loop alt else opt par and end subgraph direction " +
          "classDef class style linkStyle as of left right",
        literal: "LR RL TB TD BT",
      },
      contains: [
        hljs.COMMENT("%%", "$"),
        hljs.QUOTE_STRING_MODE,
        { className: "operator", begin: /<?[-=.]{2,}>?|\[\*\]/ },
        { className: "string", begin: /:\s/, end: /$/, excludeBegin: true },
      ],
    };
  }

  // An expected log (TEST.md, section 3.1): comments, line labels, the "after" and
  // "within" bounds, and the "..." gaps and "or" between alternatives (player traceability, Q10).
  function expected(hljs) {
    return {
      name: "Expected log",
      keywords: { keyword: "after within of" },
      contains: [
        hljs.COMMENT("#", "$"),
        { className: "symbol", begin: /^[A-Za-z]\w*:(?=\s)/ },
        { className: "meta", begin: /^\s*(?:\.\.\.|or)\s*$/ },
      ],
    };
  }

  const hljs = root.hljs;
  if (hljs) {
    hljs.registerLanguage("tla", tla);
    hljs.registerLanguage("mermaid", mermaid);
    hljs.registerLanguage("expected", expected);
  }

  // The file's lines as HTML, each segment coloured with its own grammar; the
  // segments split on line ends, so the joined text keeps every line in place.
  function colour(lines, lang) {
    return core.segments(lines, lang).map((s) => {
      const text = lines.slice(s.start - 1, s.end).join("\n");
      return hljs && s.lang && hljs.getLanguage(s.lang)
        ? hljs.highlight(text, { language: s.lang, ignoreIllegals: true }).value
        : escape(text);
    }).join("\n");
  }

  // The code view: line numbers, the coloured text, and two bands behind it, a
  // light one on the cited line's block and a strong one on the line (Q6).
  function codeView(tab, body) {
    const lines = tab.text.split("\n");
    if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
    if (tab.html === undefined) tab.html = colour(lines, core.language(tab.path));
    const line = Math.max(1, Math.min(lines.length, tab.line));
    const [a, b] = core.blockAt(lines, line);
    const code = el("div", "src-code");
    code.style.setProperty("--line", line);
    code.style.setProperty("--a", a);
    code.style.setProperty("--b", b);
    code.appendChild(el("div", "src-band src-block"));
    code.appendChild(el("div", "src-band src-line"));
    code.appendChild(el("pre", "src-gutter", lines.map((_, i) => i + 1).join("\n")));
    const pre = el("pre", "src-text hljs");
    pre.innerHTML = tab.html;  // escaped by escape() or highlight.js
    code.appendChild(pre);
    body.replaceChildren(code);
    const lh = parseFloat(getComputedStyle(pre).lineHeight);
    body.scrollTop = pre.offsetTop + (line - 0.5) * lh - body.clientHeight / 2;
  }

  // Libraries of the rendered view, pinned (ADR-0015, source panel amendment).
  const MARKED = "https://cdnjs.cloudflare.com/ajax/libs/marked/15.0.12/marked.min.js";
  const MERMAID = "https://cdnjs.cloudflare.com/ajax/libs/mermaid/11.6.0/mermaid.min.js";

  const scripts = {};
  function script(url) {
    return scripts[url] || (scripts[url] = new Promise((resolve, reject) => {
      const s = el("script");
      s.src = url;
      s.onload = resolve;
      s.onerror = () => { delete scripts[url]; reject(new Error("cannot load " + url)); };
      document.head.appendChild(s);
    }));
  }

  // marked with raw HTML shown as text, so repo text never runs as script (Q12), and
  // mermaid fences left for mermaid to draw (Q20).
  let md = null;
  function markdown() {
    md = md || new root.marked.Marked({
      gfm: true,
      renderer: {
        html: (token) => escape(token.text),
        code: (token) => token.lang === "mermaid" ? '<pre class="mermaid">' + escape(token.text) + "</pre>" : false,
        link(token) {  // false falls back to marked's own link
          return /^\s*(javascript|vbscript|data):/i.test(token.href) ? this.parser.parseInline(token.tokens) : false;
        },
      },
    });
    return md;
  }

  // mermaid, loaded and set up once for the page: the drawer's diagrams and the player's
  // controller panel (Site for grading, Q3) share it.
  let mermaidReady = null;
  function mermaid() {
    mermaidReady = mermaidReady || script(MERMAID).then(() => {
      // The theme at first draw; a later switch of the system setting shows after a reload.
      const dark = root.matchMedia && root.matchMedia("(prefers-color-scheme: dark)").matches;
      root.mermaid.initialize({ startOnLoad: false, theme: dark ? "dark" : "neutral", securityLevel: "strict" });
      return root.mermaid;
    });
    return mermaidReady;
  }
  function drawDiagrams(nodes) {
    return mermaid().then((m) => m.run({ nodes }));
  }

  // The rendered view: one element per top-level block, its source lines in data-lines="a-b";
  // the cited line's block gets the light band, and in a table its row the strong one.
  function renderedView(tab, body) {
    if (!root.marked) {
      const wait = el("p", "src-error", "Loading the rendered view…");
      body.replaceChildren(wait);
      const again = () => { if (body.firstChild === wait) renderedView(tab, body); };
      script(MARKED).then(again, (e) => {
        console.warn("Source panel:", e);
        if (body.firstChild === wait) codeView(tab, body);
      });
      return;
    }
    if (tab.md === undefined) {
      const tokens = markdown().lexer(tab.text);
      const ranges = core.tokenRanges(tokens.map((t) => t.raw));
      const page = el("div", "src-md");
      const blocks = tokens.map((t, i) => {
        if (!ranges[i]) return null;
        const b = el("div", "src-blk");
        b.dataset.lines = ranges[i][0] + "-" + ranges[i][1];
        b.innerHTML = markdown().parser([t]);  // raw HTML escaped by the html renderer
        page.appendChild(b);
        return b;
      });
      tab.md = { page, tokens, ranges, blocks, diagrams: [...page.querySelectorAll("pre.mermaid")] };
    }
    const { page, tokens, ranges, blocks, diagrams } = tab.md;
    page.querySelectorAll(".src-on, .src-row").forEach((e) => e.classList.remove("src-on", "src-row"));
    body.replaceChildren(page);
    const i = core.tokenAt(ranges, tab.line);
    if (i < 0) return;
    blocks[i].classList.add("src-on");
    let target = blocks[i];
    if (tokens[i].type === "table") {
      target = blocks[i].querySelectorAll("tr")[core.tableRow(ranges[i], tab.line)] || target;
      target.classList.add("src-row");
    }
    const centre = () => {
      const r = target.getBoundingClientRect();
      body.scrollTop += r.top - body.getBoundingClientRect().top - Math.max(16, (body.clientHeight - r.height) / 2);
    };
    centre();
    if (diagrams.length) {
      tab.md.diagrams = [];  // drawn once; mermaid replaces each pre's text with its SVG
      drawDiagrams(diagrams).then(() => { if (body.firstChild === page) centre(); },
        (e) => console.warn("Source panel: mermaid", e));
    }
  }

  // A file tab's head and body: its path and line, its permalink, the Rendered/Code toggle
  // of a Markdown file, then the file in `show` (codeView or renderedView), or why not.
  function fileView(show) {
    return {
      name: (tab) => tab.path.split("/").pop(),
      title: (tab) => tab.path,
      draw(tab, ui) {
        const { body, where, github, viewSlot } = ui;
        body.classList.remove("src-side-body");
        github.hidden = false;
        where.textContent = tab.path + ":" + tab.line;
        github.href = ui.permalink(tab.path, tab.line);
        if (core.language(tab.path) === "markdown") {
          for (const [v, label] of [["r", "Rendered"], ["c", "Code"]]) {
            const b = el("button", "src-view", label);
            b.type = "button";
            b.setAttribute("aria-pressed", String(tab.view === v));
            b.addEventListener("click", () => { tab.view = v; ui.redraw(); });  // redraw saves the r|c field
            viewSlot.appendChild(b);
          }
        }
        if (tab.error) {
          const p = el("p", "src-error", core.missingText(tab.path, tab.error, location.protocol) + " ");
          const a = el("a", "", "Open it on GitHub ↗");
          a.href = github.href;
          a.target = "_blank";
          a.rel = "noopener";
          p.appendChild(a);
          body.replaceChildren(p);
        } else if (tab.text === undefined) {
          body.replaceChildren(el("p", "src-error", "Loading " + tab.path + "…"));
        } else {
          show(tab, body);
        }
      },
    };
  }

  // The side-by-side view: one pane per language, each its file's code view at its line,
  // each with its own GitHub link (so the head has none); a language that cites the id
  // nowhere says so. site.css lays the panes in three columns when the drawer is wide
  // enough for a readable line, else one above the other.
  const sideView = {
    name: (tab) => tab.path + " · Ada, Java, Rust",
    title: (tab) => tab.path + " in Ada, Java and Rust, side by side",
    draw(tab, ui) {
      const { body } = ui;
      body.classList.add("src-side-body");
      ui.github.hidden = true;
      ui.where.textContent = tab.path + " in Ada, Java and Rust";
      const panes = el("div", "src-side");
      const loaded = [];  // [pane, its scroll box]: drawn once the panes are laid out
      for (const p of tab.panes) {
        const pane = el("section", "src-pane");
        const head = el("div", "src-pane-head");
        head.appendChild(el("strong", "", p.name));
        const scroll = el("div", "src-body src-pane-body");
        if (!p.path) {
          scroll.appendChild(el("p", "src-error", "No " + p.name + " location cites " + tab.path + "."));
        } else {
          if (p.label !== p.language) head.appendChild(el("span", "src-pane-kind", p.label));  // "SPARK proof", "Rust, unit-level"
          const a = el("a", "src-where", p.path + ":" + p.line + " ↗");
          a.href = ui.permalink(p.path, p.line);
          a.target = "_blank";
          a.rel = "noopener";
          a.title = "Open on GitHub";
          head.appendChild(a);
          if (p.error) scroll.appendChild(el("p", "src-error", core.missingText(p.path, p.error, location.protocol)));
          else if (p.text === undefined) scroll.appendChild(el("p", "src-error", "Loading " + p.path + "…"));
          else loaded.push([p, scroll]);
        }
        pane.append(head, scroll);
        panes.appendChild(pane);
      }
      body.replaceChildren(panes);
      for (const [p, scroll] of loaded) codeView(p, scroll);  // laid out first, so the line centres
    },
  };

  const views = { c: fileView(codeView), r: fileView(renderedView), s: sideView };

  function create(options) {
    const tabs = [];
    let active = -1;
    const drawer = el("aside", "src-drawer");
    drawer.hidden = true;
    drawer.setAttribute("aria-label", "Source");
    const strip = el("div", "src-tabs");
    strip.setAttribute("role", "tablist");
    const head = el("div", "src-head");
    const where = el("code", "src-where");
    const viewSlot = el("span", "src-views");  // the view toggle goes here
    const github = el("a", "src-github", "Open on GitHub ↗");
    github.target = "_blank";
    github.rel = "noopener";
    head.append(where, viewSlot, github);
    const body = el("div", "src-body");
    body.setAttribute("role", "tabpanel");
    drawer.append(strip, head, body);
    document.body.appendChild(drawer);

    const state = () => ({ tabs: tabs.map(({ path, line, view }) => ({ path, line, view })), active });

    function draw() {
      drawer.hidden = active < 0;
      document.body.classList.toggle("src-open", active >= 0);
      strip.replaceChildren();
      tabs.forEach((tab, i) => {
        const t = el("span", "src-tab" + (i === active ? " on" : ""));
        const pick = el("button", "src-pick", views[tab.view].name(tab));
        pick.type = "button";
        pick.title = views[tab.view].title(tab);
        pick.setAttribute("role", "tab");
        pick.setAttribute("aria-selected", String(i === active));
        pick.addEventListener("click", () => { active = i; draw(); });
        const x = el("button", "src-x", "×");
        x.type = "button";
        x.setAttribute("aria-label", "Close " + tab.path);
        x.addEventListener("click", () => close(i));
        t.append(pick, x);
        strip.appendChild(t);
      });
      if (persistCalled) save(key, state());
      if (options.onChange) options.onChange(state());
      if (active < 0) return;
      {  // scroll the tab strip only, never the window (Step scroll, Q9)
        const r = strip.children[active].getBoundingClientRect(), b = strip.getBoundingClientRect();
        if (r.left < b.left) strip.scrollLeft += r.left - b.left;
        else if (r.right > b.right) strip.scrollLeft += r.right - b.right;
      }
      viewSlot.replaceChildren();
      const tab = tabs[active];
      views[tab.view].draw(tab, { body, where, github, viewSlot, permalink: options.permalink, redraw: draw });
    }

    // Fetches path into `into` ({ text } or { error }), then redraws if `tab` shows.
    function fetchInto(path, into, tab) {
      options.fetchText(path).then(
        (text) => { into.text = text; },
        (e) => { into.error = String((e && e.message) || e); }
      ).then(() => { if (tabs[active] === tab) draw(); });
    }

    function open(path, line, view) {
      const side = view === "s";  // an id's tab never stands for a file of the same name
      let i = tabs.findIndex((t) => t.path === path && Boolean(t.panes) === side);
      if (i < 0) {
        const tab = { path, line, view: core.initialView(path, view) };
        tabs.push(tab);
        i = tabs.length - 1;
        if (!side) fetchInto(path, tab, tab);
        else {
          tab.panes = (options.panes ? options.panes(path) : []).map((p) => Object.assign({}, p));
          for (const p of tab.panes) if (p.path) fetchInto(p.path, p, tab);
        }
      }
      tabs[i].line = line;
      active = i;
      draw();
    }

    function close(i) {
      tabs.splice(i, 1);
      if (active >= tabs.length || active > i) active--;
      draw();
    }

    // A hash with tabs wins over localStorage, so a shared link reopens its panel (Q14, Q18, Q19);
    // one with no well-formed tab (only the player's step, say) leaves the saved tabs in force.
    // With key null, localStorage is neither read nor written (Site for grading, Q13).
    let key = null, persistCalled = false;
    function persist(storageKey, keep) {
      key = storageKey;
      persistCalled = true;
      const kept = core.startState(location.hash.slice(1), key === null ? null : load(key), keep);
      if (kept) {
        for (const t of kept.tabs) open(t.path, t.line, t.view);
        const a = kept.tabs[kept.active];
        open(a.path, a.line, a.view);
      } else {
        save(key, state());  // clears a hash or entry that held no tab to keep
      }
    }

    // A plain click on `a` opens path at line in the drawer; a modified or middle
    // click still follows the link's own href (the permalink).
    function link(a, path, line) {
      a.addEventListener("click", (e) => {
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        open(path, line);
      });
    }

    const sideBySide = (id) => open(id, 1, "s");

    return { open, close, state, persist, link, sideBySide };
  }

  // localStorage can throw (blocked, private mode, quota); the drawer then works and the
  // hash alone keeps its state.
  function load(key) {
    try {
      return localStorage.getItem(key) || "";
    } catch (e) {
      console.warn("Source panel: cannot read localStorage", e);
      return "";
    }
  }

  // The hash text, without a history entry; no text, no "#".
  function writeHash(text) {
    history.replaceState(history.state, "", text ? "#" + text : location.pathname + location.search);
  }

  // The state in the hash, beside the player's step, and under key in localStorage
  // unless key is null.
  function save(key, state) {
    const text = core.encodeState(state);
    writeHash(core.withState(location.hash.slice(1), state));
    if (key === null) return;
    try {
      localStorage.setItem(key, text);
    } catch (e) {
      console.warn("Source panel: cannot write localStorage", e);
    }
  }

  // The captured file at `base + path` (runs/src/ for the scenario capture).
  function fetcher(base) {
    return async (path) => {
      const res = await fetch(base + path, { cache: "no-cache" }); // revalidate: a cached copy may predate the deploy
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.text();
    };
  }

  root.SourceDrawer = { create, fetcher, views, writeHash, mermaid, el };
})(this);
