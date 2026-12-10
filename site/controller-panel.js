// The player's controller panel (Site for grading, Q3, Q11, Q16, Q17): one tab per
// controller, Road, Span and River. The tab follows the acting controller; a click pins
// it until a click on it again, or on "Follow", unpins it. What a tab shows is the
// page's: the body is drawn by the `draw` it is given, so that a run shows SPEC.md's
// diagrams and a TLA+ trace (#264) can show the model's variables in the same panel.
//
//   const panel = ControllerPanel.create(host, { draw: (who, body) => {} });
//   panel.show(actor);  // the step's acting controller ("Road", "Span", "River" or null):
//                       // switches to it unless a tab is pinned, then draws the tab
//   panel.shown();      // the tab shown
//
// ControllerPanel.diagrams(sources) draws SPEC.md's Mermaid source of each machine
// (SourceCore.stateMachines) once, with the mermaid the drawer loads; its .place(who,
// body, view) puts that controller's drawing in body and lights what
// SourceCore.machineSteps says for the step (view: { lit, edges, boxes, … }): the lit
// state, a choice's diamond included, the Tn edges and the Tn boxes.
(function (root) {
  "use strict";
  const core = root.SourceCore;
  const ORDER = core.CONTROLLERS;
  const el = root.SourceDrawer.el;

  function create(host, { draw }) {
    let pinned = null, actor = null, current = null;
    host.classList.add("ctl");
    const bar = el("div", "ctl-tabs");
    bar.setAttribute("role", "tablist");
    bar.setAttribute("aria-label", "Controllers");
    const body = el("div", "ctl-body");
    body.setAttribute("role", "tabpanel");
    body.id = "ctlBody";
    const tabs = {};
    for (const who of ORDER) {
      const b = el("button", "ctl-tab", who);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.id = "ctlTab" + who;
      b.setAttribute("aria-controls", body.id);
      b.addEventListener("click", () => {
        pinned = pinned === who ? null : who;  // a click on the pinned tab unpins it
        refresh();
      });
      tabs[who] = b;
      bar.appendChild(b);
    }
    const follow = el("button", "ctl-follow", "Follow");
    follow.type = "button";
    follow.title = "Unpin: the tab follows the acting controller";
    follow.addEventListener("click", () => { pinned = null; refresh(); });
    bar.appendChild(follow);
    host.replaceChildren(bar, body);

    function refresh() {
      current = core.panelTab(pinned, actor, current);
      for (const who of ORDER) {
        const b = tabs[who];
        b.setAttribute("aria-selected", String(who === current));
        b.classList.toggle("acting", who === actor);
        b.classList.toggle("pinned", who === pinned);
        b.title = who === pinned ? "Pinned: click to follow the acting controller again" : "Click to pin this tab";
      }
      follow.hidden = !pinned;
      body.setAttribute("aria-labelledby", tabs[current].id);
      draw(current, body);
    }

    return {
      show(next) { actor = next; refresh(); },
      shown: () => current,
    };
  }

  // Each controller's drawing, from SPEC.md's Mermaid source as captured: mermaid draws
  // the arrows as path#edge<i> in the source's order (SourceCore.transitionOf's index),
  // their labels as g.edgeLabel in that order, and each state as
  // g#state-<name>-<n>. Those ids are dropped for data- attributes, so that three
  // drawings (and the drawer's) can share the page.
  async function diagrams(sources) {
    const mermaid = await root.SourceDrawer.mermaid();
    const drawn = {};
    for (const who of Object.keys(sources)) {
      const { svg } = await mermaid.render("ctl-" + who, sources[who]);
      const box = el("div", "ctl-diagram");
      box.innerHTML = svg;  // mermaid's own output, securityLevel strict
      const s = box.querySelector("svg");
      s.removeAttribute("style");  // its max-width; the panel sizes it
      const view = s.viewBox.baseVal;
      s.dataset.width = String(view.width);
      for (const p of s.querySelectorAll("path[id^='edge']")) {
        const m = /^edge(\d+)$/.exec(p.id);
        if (m) { p.dataset.edge = m[1]; p.removeAttribute("id"); }
      }
      s.querySelectorAll("g.edgeLabels > g.edgeLabel").forEach((g, i) => { g.dataset.edge = String(i); });
      for (const g of s.querySelectorAll("g.node[id^='state-']")) {
        const m = /^state-(.+)-\d+$/.exec(g.id);
        if (m) { g.dataset.state = m[1]; g.removeAttribute("id"); }
      }
      drawn[who] = box;
    }
    return {
      place(who, body, view) {
        const box = drawn[who];
        if (!box) return;
        body.appendChild(box);
        const s = box.querySelector("svg");
        // At least 3/4 of its own size, so that its text stays legible; the box scrolls.
        s.style.width = Math.max(box.clientWidth, 0.75 * Number(s.dataset.width)) + "px";
        for (const e of s.querySelectorAll(".tn, .lit")) e.classList.remove("tn", "lit");
        const states = (name) => s.querySelectorAll("g.node[data-state='" + CSS.escape(name) + "']");
        for (const g of states(view.lit || "")) g.classList.add("lit");
        for (const i of view.edges) for (const e of s.querySelectorAll("[data-edge='" + i + "']")) e.classList.add("tn");
        for (const name of view.boxes) for (const g of states(name)) g.classList.add("tn");
        // Scroll the drawing's box only, never the window, to the highlight and the lit
        // state together, or, when they do not fit in the box, to the lit state alone.
        const around = (els) => els.map((e) => e.getBoundingClientRect()).reduce((a, b) => ({
          left: Math.min(a.left, b.left), top: Math.min(a.top, b.top),
          right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom),
        }));
        const lit = [...s.querySelectorAll("g.node.lit")];
        const focus = [...s.querySelectorAll("path.tn, g.node.tn")].concat(lit);
        if (!focus.length) return;
        const b = box.getBoundingClientRect();
        let r = around(focus);
        if (lit.length && (r.right - r.left > b.width || r.bottom - r.top > b.height)) r = around(lit);
        box.scrollLeft += (r.left + r.right) / 2 - (b.left + b.right) / 2;
        box.scrollTop += (r.top + r.bottom) / 2 - (b.top + b.bottom) / 2;
      },
    };
  }

  root.ControllerPanel = { create, diagrams };
})(this);
