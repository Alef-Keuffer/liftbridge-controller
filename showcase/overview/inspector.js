// Reusable source inspector for redesigned pages (Simulation, Comparison, Traceability,
// Verification): wraps site/source.js's SourceDrawer with revision metadata, explicit
// Close and Escape exit, focus preservation, Browser Back sync, pause-on-open hook,
// side-by-side vs focused small-screen layout, and reusable id chips.
// Grader experience Q17, Q23, Q45, Q47a, Q50; ADR-0015, ADR-0016.
(function (root) {
  "use strict";

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // If the trigger lived inside a popover, return focus to the button that opened it
  // instead of a hidden popover element.
  function focusTarget(node) {
    if (!node || !node.isConnected) return null;
    const pop = node.closest && node.closest("[popover]");
    if (pop && pop.id) {
      const toggle = document.querySelector('[popovertarget="' + pop.id + '"]');
      if (toggle) return toggle;
    }
    return node;
  }

  let popoverSeq = 0;

  function create(options) {
    let opener = null;
    let wasOpen = false;
    let syncing = false;
    let closing = false;
    let keepFn = () => true;
    let persisted = false;

    const revisionText = (tab) => {
      if (typeof options.revision === "function") return options.revision(tab) || "";
      return options.revision || "";
    };

    const backdrop = el("div", "src-backdrop");
    backdrop.hidden = true;
    document.body.appendChild(backdrop);

    const drawer = root.SourceDrawer.create({
      fetchText: options.fetchText,
      permalink: options.permalink,
      panes: options.panes,
      onChange(state) {
        if (closing) return;
        const openNow = state.active >= 0;
        backdrop.hidden = !openNow;
        if (openNow) {
          const tab = state.tabs[state.active];
          const text = revisionText(tab);
          rev.textContent = text;
          rev.hidden = !text;
        }
        if (!wasOpen && openNow) {
          if (options.onOpen) options.onOpen(state);
          closeBtn.focus({ preventScroll: true });
        } else if (wasOpen && !openNow) {
          restoreFocus();
          if (options.onClose) options.onClose();
        }
        wasOpen = openNow;
        if (options.onChange) options.onChange(state);
      },
    });

    const panel = document.body.lastElementChild;
    panel.classList.add("src-inspector");
    panel.setAttribute("aria-label", "Source inspector");

    // Put tabs and a permanent Close button in one top bar so keyboard and small-screen
    // readers always have an explicit exit regardless of how many tabs are open.
    const strip = panel.querySelector(".src-tabs");
    const bar = el("div", "src-bar");
    const closeBtn = el("button", "src-close", "Close");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close source inspector");
    panel.insertBefore(bar, strip);
    bar.append(strip, closeBtn);

    const head = panel.querySelector(".src-head");
    const github = head.querySelector(".src-github");
    const rev = el("span", "src-rev");
    rev.hidden = true;
    head.insertBefore(rev, github);

    const isOpen = () => drawer.state().active >= 0;

    function restoreFocus() {
      const target = (opener && opener.isConnected && opener) ||
        (options.fallbackFocus && options.fallbackFocus());
      opener = null;
      if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
    }

    function open(path, line, view, trigger) {
      if (!isOpen()) {
        opener = focusTarget(trigger || document.activeElement);
        if (!syncing && persisted) {
          history.pushState(Object.assign({}, history.state, { srcInspector: true }), "", location.href);
        }
      }
      if (options.onOpen) options.onOpen(drawer.state());
      drawer.open(path, line, view);
    }

    function sideBySide(id, trigger) {
      open(id, 1, "s", trigger);
    }

    function closeAll() {
      if (!isOpen()) return;
      closing = true;
      try {
        while (drawer.state().tabs.length > 1) drawer.close(0);
      } finally {
        closing = false;
      }
      if (drawer.state().tabs.length) drawer.close(0);
    }

    closeBtn.addEventListener("click", closeAll);
    backdrop.addEventListener("click", closeAll);

    // Escape closes the inspector (after any open popover closes on its own Escape).
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !isOpen()) return;
      if (document.querySelector("[popover]:popover-open")) return;
      event.preventDefault();
      closeAll();
    });

    // Browser Back / Forward sync: when the hash no longer carries src=, close cleanly
    // and return focus; when it carries tabs, reopen them paused.
    window.addEventListener("popstate", () => {
      if (!persisted) return;
      const hash = location.hash.slice(1);
      const wanted = root.SourceCore.startState(hash, null, keepFn);
      syncing = true;
      try {
        if (!wanted) {
          closeAll();
        } else {
          closing = true;
          try {
            while (drawer.state().tabs.length) drawer.close(0);
          } finally {
            closing = false;
          }
          wasOpen = false;
          if (options.onOpen) options.onOpen(wanted);
          for (const t of wanted.tabs) drawer.open(t.path, t.line, t.view);
          const a = wanted.tabs[wanted.active];
          drawer.open(a.path, a.line, a.view);
        }
      } finally {
        syncing = false;
      }
      if (options.onPopState) options.onPopState();
    });

    function persist(storageKey, keep) {
      persisted = true;
      keepFn = keep || (() => true);
      syncing = true;
      try {
        drawer.persist(storageKey, keepFn);
      } finally {
        syncing = false;
      }
    }

    // Plain click opens in the inspector; modified or middle click follows the permalink.
    // local-capture tells offline.css not to append "(requires internet)" to in-app links.
    function link(a, path, line, view) {
      if (!a.getAttribute("href")) a.href = options.permalink(path, line);
      a.classList.add("local-capture");
      a.addEventListener("click", (event) => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        open(path, line, view, a);
      });
      return a;
    }

    // Reusable id chip: clicking the id opens its primary location; the toggle opens a
    // popover with every location grouped by language (and side-by-side when panes exist).
    function idChip(id, idIndex) {
      const chip = el("span", "idchip");
      const { first, groups } = root.SourceCore.idLocations(idIndex && idIndex.ids[id], idIndex && idIndex.kinds);
      if (!first) {
        chip.appendChild(el("span", "idchip-plain", id));
        return chip;
      }
      const primary = el("a", "idchip-link", id);
      link(primary, first[0], first[1]);
      const toggle = el("button", "idchip-more", "▾");
      toggle.type = "button";
      toggle.setAttribute("aria-label", "Every location of " + id);
      const pop = el("div", "idpop");
      pop.id = "insp-pop-" + ++popoverSeq;
      pop.popover = "auto";
      toggle.setAttribute("popovertarget", pop.id);
      const title = el("div", "idpop-head");
      title.appendChild(el("strong", "", id));
      if (options.panes) {
        const panes = options.panes(id);
        if (panes && panes.some((p) => p.path)) {
          const cmp = el("button", "idpop-side", "Ada, Java, Rust");
          cmp.type = "button";
          cmp.addEventListener("click", () => {
            pop.hidePopover();
            sideBySide(id, toggle);
          });
          title.appendChild(cmp);
        }
      }
      if (options.trace) {
        const trace = el("a", "idpop-trace", "Evidence for " + id + " →");
        trace.href = options.trace(id);
        title.appendChild(trace);
      }
      pop.appendChild(title);
      for (const [label, list, unit] of groups) {
        const row = el("p", unit ? "idpop-row idpop-unit" : "idpop-row");
        row.appendChild(el("span", "idpop-kind", label));
        for (const [path, n] of list) {
          const a = el("a", "", path + ":" + n);
          link(a, path, n);
          row.appendChild(a);
        }
        pop.appendChild(row);
      }
      pop.addEventListener("click", (event) => {
        if (event.target.closest("a")) pop.hidePopover();
      });
      chip.append(primary, toggle, pop);
      return chip;
    }

    return {
      open,
      sideBySide,
      close: drawer.close,
      closeAll,
      isOpen,
      state: drawer.state,
      persist,
      link,
      idChip,
    };
  }

  root.SourceInspector = { create };
})(this);
