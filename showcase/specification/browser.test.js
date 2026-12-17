"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { REPO, SITE, staticSite, skip, chooseTheme, sendKey } = require("../build/harness.js");

const SPEC_LINES = fs.readFileSync(path.join(SITE, "runs/src/SPEC.md"), "utf8").split("\n");
const quoted = (cell) => cell.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/\*\*?/g, "");
const SPEC_CARDS = ["J1", "J2", "C1", "D1", "D2", "D3", "D4", "D5", "P1", "D11", "P2", "P13", "D12", "D20"];

test("Specification quotes its diagrams and requirements from the captured SPEC.md offline in both themes", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-offline-spec-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("python3", [path.join(REPO, "showcase", "build", "offline.py"), root]);
  const { browser, base } = await staticSite(t, root);
  browser.allowedOrigin = new URL(base).origin;
  browser.blocked = [];
  await browser.send("Fetch.enable", {}, browser.session);
  await browser.send("Emulation.setDeviceMetricsOverride",
    { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, browser.session);
  await browser.go(base + "specification/index.html");
  await browser.until("document.body.dataset.drawn", "four diagrams");
  await chooseTheme(browser, "light");
  await browser.until("document.body.dataset.drawn === 'neutral'", "four diagrams in the light theme");

  const cards = await browser.evalOrNull(`[...document.querySelectorAll('.card')].map(c => ({
    id: c.dataset.id, cite: c.querySelector('.cite').textContent,
    cells: [...c.querySelectorAll('dd')].map(d => d.textContent) }))`);
  assert.deepEqual(cards.map(c => c.id), SPEC_CARDS);
  for (const { id, cite, cells } of cards) {
    const row = SPEC_LINES[Number(cite.split(":")[1]) - 1];
    assert.ok(row.startsWith("| " + id + " |"), cite + " holds " + id);
    assert.deepEqual(cells, row.slice(2, -2).split(" | ").slice(1).map(quoted), id);
  }
  const protocol = await browser.evalOrNull(`[...document.querySelectorAll('#protocol li')].map(li =>
    [li.querySelector('.cite').textContent, li.querySelector('p').textContent])`);
  assert.deepEqual(protocol.map(([, text]) => text.split(" ")[0]), ["At", "Request.", "Release", "Granted", "Release", "Granted", "Fault."]);
  for (const [cite, text] of protocol) {
    assert.equal(quoted(SPEC_LINES[Number(cite.split(":")[1]) - 1].slice(2)), text, cite);
  }
  assert.equal(await browser.evalOrNull("new Set([...document.querySelectorAll('[id]')].map(e => e.id)).size === document.querySelectorAll('[id]').length"), true, "unique ids");
  const transitions = await browser.evalOrNull(`[...document.querySelectorAll('.transitions li')].map(li =>
    [li.dataset.tn, li.querySelector('.cite').textContent, li.querySelector('code').textContent])`);
  assert.deepEqual(transitions.map(([tn]) => tn), ["T3", "T4", "T5", "T6", "T11", "T12", "T35", "T20", "T13", "T14", "T15", "T16", "T17", "T34"]);
  for (const [tn, cite, text] of transitions) {
    const line = SPEC_LINES[Number(cite.split(":")[1]) - 1];
    assert.equal(line.trim(), text, tn);
    assert.match(line, new RegExp(": " + tn + "( |$)"));
  }
  const figures = await browser.evalOrNull(`[...document.querySelectorAll('figure')].map(f =>
    [f.querySelector('figcaption').textContent, f.querySelector('.cite').textContent, f.querySelector('svg')?.getBoundingClientRect().width])`);
  assert.deepEqual(figures.map(([caption]) => caption.split(" ").slice(0, 2).join(" ")), ["Figure 2.", "Figure 4.", "Figure 5.", "Figure 6."]);
  for (const [, cite, width] of figures) {
    assert.equal(SPEC_LINES[Number(cite.split(":")[1]) - 1], "```mermaid");
    assert.ok(width > 300, cite + " drawn " + width);
  }
  assert.equal(await browser.evalOrNull("document.querySelector('figure svg').textContent.includes('\\\\n')"), false, "line breaks, not \\n");
  assert.match(await browser.evalOrNull("document.querySelector('figure svg .edgeLabel p').innerHTML"), /↓<br>↑/);
  const key = (k, code) => sendKey(browser, k, code);
  const lit = "[...document.querySelectorAll('figure[data-figure=Road] .lit')].map(e => e.tagName)";
  assert.deepEqual(await browser.evalOrNull(lit), []);
  await browser.evalOrNull("document.querySelector('[data-id=D5] .cite').focus(), true");
  const reached = [];
  for (let i = 0; i < 3; i++) {
    await key("Tab", 9);
    reached.push(await browser.evalOrNull("document.activeElement.getAttribute('aria-label') || document.activeElement.textContent"));
  }
  assert.deepEqual(reached.slice(1), ["SPEC.md:336", "SPEC.md:345"], "the M1 diagram region, its caption, then T3");
  assert.match(reached[0], /^Figure 4\. .*scrollable$/);
  assert.equal(await browser.evalOrNull("getComputedStyle(document.activeElement).outlineStyle !== 'none'"), true, "visible focus");
  assert.deepEqual((await browser.evalOrNull(lit)).sort(), ["g", "path"], "T3's arrow and label lit");
  assert.match(await browser.evalOrNull("document.querySelector('figure[data-figure=Road] g.lit').textContent"), /^T3 Revoke/);
  await key("Enter", 13);
  await browser.until("document.querySelector('.src-drawer:not([hidden]) .src-md .src-on')", "T3 in the captured SPEC.md");
  assert.equal(await browser.evalOrNull("document.querySelector('.src-where').textContent"), transitions[0][1]);
  assert.equal(await browser.evalOrNull("document.querySelector('.src-rev').textContent"), "Capture 2026-12-11 · 66a6c80");
  await key("Escape", 27);
  await browser.until("document.querySelector('.src-drawer').hidden", "closed by Escape");
  assert.equal(await browser.evalOrNull("document.activeElement.closest('li').dataset.tn"), "T3");

  for (const [theme, width] of [["dark", 1366], ["light", 360], ["dark", 360]]) {
    await browser.send("Emulation.setDeviceMetricsOverride", { width, height: 740, deviceScaleFactor: 1, mobile: false }, browser.session);
    await chooseTheme(browser, theme);
    await browser.until("document.body.dataset.drawn === '" + (theme === "dark" ? "dark" : "neutral") + "'", theme + " diagrams");
    const ratios = await browser.evalOrNull(`(() => {
      const ctx = document.createElement('canvas').getContext('2d');
      const paper = getComputedStyle(document.documentElement).backgroundColor;
      function luminance(color) {
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data.slice(0, 3);
        const linear = v => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4;
        return .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);
      }
      const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
      return [...document.querySelectorAll('figure svg')].map(s => {
        const node = s.querySelector('g.node:has(.nodeLabel)');
        const edge = s.querySelector('g.edgeLabel:has(rect, .labelBkg) :is(p, span)');
        const behind = getComputedStyle(edge.closest('.labelBkg') || edge.closest('g.edgeLabel').querySelector('rect')).backgroundColor;
        return [contrast(getComputedStyle(node.querySelector('.nodeLabel')).color, getComputedStyle(node.querySelector('rect, path')).fill),
          contrast(getComputedStyle(edge).color, behind),
          contrast(getComputedStyle(s.closest('figure').querySelector('figcaption')).color, paper)];
      }).flat();
    })()`);
    for (const ratio of ratios) assert.ok(ratio >= 4.5, theme + " " + width + " " + ratios);
    const strokes = await browser.evalOrNull(`(() => {
      const ctx = document.createElement('canvas').getContext('2d');
      const paper = getComputedStyle(document.documentElement).backgroundColor;
      function luminance(color) {
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data.slice(0, 3);
        const linear = v => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4;
        return .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);
      }
      const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
      return [...document.querySelectorAll('figure svg :is(g.node, g.cluster, g.edgePaths) :is(rect, path, circle, polygon)')]
        .map(e => getComputedStyle(e)).filter(c => c.stroke !== 'none' && parseFloat(c.strokeWidth) > 0)
        .map(c => [c.stroke, contrast(c.stroke, paper)]).filter(([, ratio]) => ratio < 3);
    })()`);
    assert.deepEqual(strokes, [], theme + " " + width + " figure boundaries reach 3:1");
    assert.ok(await browser.evalOrNull("document.documentElement.scrollWidth <= innerWidth"), "no page scroll at " + width);
  }
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.blocked, []);
});
