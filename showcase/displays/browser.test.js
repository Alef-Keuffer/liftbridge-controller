"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { REPO, staticSite, skip, chooseTheme, sendKey } = require("../build/harness.js");

const PAGES = ["overview/", "simulation/", "compare/", "specification/", "verification/", "process/",
  "demonstration/", "about/", "traceability/"];
const DISPLAYS = [[360, 740], [390, 844], [1366, 650], [1366, 768], [1440, 900], [1920, 1080], [2560, 1600],
  [1728, 1117, 2]];
const DESKTOP_WIDTH = 1366;
const SETTLE_MS = 400;
const STILL_SAMPLES = 4;
const ROUNDING_SHARE = 0.002;
const TABS = 25;
const TEXT_CONTRAST = 4.5;
const LARGE_TEXT_CONTRAST = 3;
const GRAPHIC_CONTRAST = 3;

const BROWSER_COLOURS = `
  const rgba = c => {
    const n = c.match(/[\\d.]+/g).map(Number);
    return c.startsWith('color(') ? [n[0] * 255, n[1] * 255, n[2] * 255, n.length > 3 ? n[3] : 1] : [n[0], n[1], n[2], n.length > 3 ? n[3] : 1];
  };
  const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3])).concat(1);
  const lum = c => {
    const [r, g, b] = c.slice(0, 3).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const backOf = e => {
    const chain = [];
    for (let p = e; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.backgroundImage !== 'none') return null;
      chain.push(rgba(s.backgroundColor));
    }
    return chain.reverse().reduce((under, top) => over(top, under), [255, 255, 255, 1]);
  };
  const visible = e => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && +s.opacity > 0;
  };
`;

const LAYOUT = `(() => {
  ${BROWSER_COLOURS}
  const out = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways');
  const name = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ' "' + e.textContent.trim().slice(0, 30) + '"';
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e) || e.closest('svg')) continue;
    const s = getComputedStyle(e);
    if (/hidden|clip/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 1) out.push('clips ' + name(e));
    if (/hidden|clip/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1) out.push('clips ' + name(e));
  }
  const inView = e => {
    let { left, right, top, bottom } = e.getBoundingClientRect();
    for (let p = e.parentElement; p; p = p.parentElement) {
      if (getComputedStyle(p).overflow === 'visible') continue;
      const q = p.getBoundingClientRect();
      left = Math.max(left, q.left); right = Math.min(right, q.right); top = Math.max(top, q.top); bottom = Math.min(bottom, q.bottom);
    }
    return right - left > 2 && bottom - top > 2 ? { left, right, top, bottom } : null;
  };
  const boxes = [...document.querySelectorAll('a, button, input, select, summary')].filter(visible)
    .flatMap(e => getComputedStyle(e).display === 'inline' ? [...e.getClientRects()].map(r => [e, r]) : [[e, inView(e)]])
    .filter(([, r]) => r);
  boxes.forEach(([a, r], i) => boxes.slice(i + 1).forEach(([b, q]) => {
    if (a.contains(b) || b.contains(a)) return;
    if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 2 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 2)
      out.push('overlaps ' + name(a) + ' and ' + name(b));
  }));
  return [...new Set(out)];
})()`;

const TOGETHER = `(() => {
  const parts = ['#scene', '#event', '#play'].map(q => document.querySelector(q)?.getBoundingClientRect());
  if (parts.some(r => !r)) return true;
  return Math.max(...parts.map(r => r.bottom)) - Math.min(...parts.map(r => r.top)) <= innerHeight;
})()`;

const CONTRAST = `(() => {
  ${BROWSER_COLOURS}
  const out = [];
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('svg') || !visible(e) || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const back = backOf(e);
    if (!back) continue;
    const s = getComputedStyle(e), size = parseFloat(s.fontSize);
    const large = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700);
    const got = ratio(over(rgba(s.color), back), back);
    if (got < (large ? ${LARGE_TEXT_CONTRAST} : ${TEXT_CONTRAST})) out.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ' "' + e.textContent.trim().slice(0, 30) + '" ' + got.toFixed(2));
  }
  return out;
})()`;

const DIAGRAMS = `(() => {
  ${BROWSER_COLOURS}
  const page = backOf(document.body);
  const out = [];
  document.querySelectorAll('svg').forEach((svg, i) => {
    if (!visible(svg)) return;
    const own = rgba(getComputedStyle(svg).backgroundColor);
    const ground = own[3] ? over(own, page) : page;
    const boxes = [...svg.querySelectorAll('rect, polygon')].filter(visible)
      .filter(e => getComputedStyle(e).fill.startsWith('rgb'));
    for (const e of svg.querySelectorAll('*')) {
      if (!visible(e) || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      const s = getComputedStyle(e);
      if (e.tagName === 'style') continue;
      const ink = rgba(e instanceof SVGElement ? s.fill : s.color);
      const at = e.getBoundingClientRect(), x = at.left + at.width / 2, y = at.top + at.height / 2;
      const under = boxes.filter(b => {
        const r = b.getBoundingClientRect();
        return r.left <= x && x <= r.right && r.top <= y && y <= r.bottom;
      }).pop();
      const back = under ? over(rgba(getComputedStyle(under).fill), ground) : ground;
      const got = ratio(over(ink, back), back);
      if (got < ${TEXT_CONTRAST}) out.push('diagram ' + (svg.id || i) + ' label "' + e.textContent.trim().slice(0, 20) + '" ' + got.toFixed(2));
    }
    if (!own[3]) for (const e of svg.querySelectorAll('path, line, rect, polygon, circle')) {
      const stroke = getComputedStyle(e).stroke;
      if (!stroke.startsWith('rgb') || !visible(e)) continue;
      const got = ratio(over(rgba(stroke), ground), ground);
      if (got < ${GRAPHIC_CONTRAST}) { out.push('diagram ' + (svg.id || i) + ' line ' + got.toFixed(2)); break; }
    }
  });
  return out;
})()`;

const FOCUSED = `(() => {
  let e = document.activeElement;
  while (e && e.contentDocument) e = e.contentDocument.activeElement;
  if (!e || e === e.ownerDocument.body) return null;
  const s = e.ownerDocument.defaultView.getComputedStyle(e);
  const shown = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
  return shown ? 'ok' : e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ' "' + e.textContent.trim().slice(0, 30) + '"';
})()`;

async function show(browser, base, page) {
  await browser.go(base + page);
  await browser.until("document.readyState === 'complete' && !!document.querySelector('#theme')", page);
  await new Promise(resolve => setTimeout(resolve, SETTLE_MS));
}

async function settled(browser, expr, page) {
  await browser.until("document.fonts.status === 'loaded'", page + " fonts");
  let last, still = 0;
  for (let i = 0; still < STILL_SAMPLES; i++) {
    assert.ok(i < 10 * STILL_SAMPLES, page + " never settles: " + last);
    await new Promise(resolve => setTimeout(resolve, SETTLE_MS));
    const now = JSON.stringify(await browser.evalOrNull(expr));
    still = now === last ? still + 1 : 0;
    last = now;
  }
  return JSON.parse(last);
}

async function display(browser, width, height, deviceScaleFactor = 1) {
  await browser.send("Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor, mobile: width < DESKTOP_WIDTH }, browser.session);
}

async function media(browser, scheme, motion = "reduce") {
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: scheme }, { name: "prefers-reduced-motion", value: motion }],
  }, browser.session);
}

for (const [width, height, density = 1] of DISPLAYS) {
  const named = width + "×" + height + (density > 1 ? " at " + density + "×" : "");
  test("Every report page fits " + named + " without sideways scroll, clipping or overlap", { skip }, async t => {
    const { browser, base } = await staticSite(t, REPO);
    await media(browser, "light");
    await display(browser, width, height, density);
    const failures = [];
    for (const page of PAGES) {
      await show(browser, base, page);
      for (const problem of await browser.evalOrNull(LAYOUT)) failures.push(page + " " + problem);
      if (width >= DESKTOP_WIDTH && !await browser.evalOrNull(TOGETHER)) failures.push(page + " bridge, event and controls apart");
      if (browser.errors.length) failures.push(page + " threw " + browser.errors[0]);
    }
    assert.deepEqual(failures, []);
  });
}

test("High density renders the 1728×1117 layout unchanged at twice the pixels", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await media(browser, "light");
  const layout = "[devicePixelRatio, innerWidth, innerHeight, document.documentElement.scrollWidth, document.documentElement.scrollHeight]";
  for (const page of PAGES) {
    const seen = [];
    for (const density of [1, 2]) {
      await display(browser, 1728, 1117, density);
      await show(browser, base, page);
      seen.push(await settled(browser, layout, page));
    }
    assert.deepEqual(seen.map(([ratio]) => ratio), [1, 2], page);
    assert.deepEqual(seen[1].slice(1, 4), seen[0].slice(1, 4), page);
    assert.ok(Math.abs(seen[1][4] - seen[0][4]) <= seen[0][4] * ROUNDING_SHARE, page + " page height " + seen[0][4] + " then " + seen[1][4]);
  }
});

test("Every report page shows focus on each control reached by keyboard", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await media(browser, "light");
  const failures = [];
  for (const [width, height] of [[390, 844], [1366, 768]]) {
    await display(browser, width, height);
    for (const page of PAGES) {
      await show(browser, base, page);
      let reached = 0;
      for (let i = 0; i < TABS; i++) {
        await sendKey(browser, "Tab", 9);
        const focus = await browser.evalOrNull(FOCUSED);
        if (focus === "ok") reached++;
        else if (focus) failures.push(width + " " + page + " hides focus on " + focus);
      }
      if (!reached) failures.push(width + " " + page + " reached nothing by Tab");
    }
  }
  assert.deepEqual([...new Set(failures)], []);
});

test("Every report page keeps text and diagrams readable in light, dark and manual themes", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await display(browser, 1366, 768);
  const failures = [];
  const theme = "[document.documentElement.dataset.theme, getComputedStyle(document.documentElement).colorScheme]";
  const check = async (label, page) => {
    for (const problem of [...await browser.evalOrNull(CONTRAST), ...await browser.evalOrNull(DIAGRAMS)]) {
      failures.push(label + " " + page + " " + problem);
    }
  };
  for (const scheme of ["light", "dark"]) {
    await media(browser, scheme);
    for (const page of PAGES) {
      await show(browser, base, page);
      assert.deepEqual(await browser.evalOrNull(theme), [scheme, scheme], page + " follows the system " + scheme);
      await check("system " + scheme, page);
    }
  }
  for (const [system, manual] of [["light", "dark"], ["dark", "light"]]) {
    await media(browser, system);
    await show(browser, base, PAGES[0]);
    await chooseTheme(browser, manual);
    for (const page of PAGES) {
      await show(browser, base, page);
      assert.deepEqual(await browser.evalOrNull(theme), [manual, manual], page + " keeps the manual " + manual);
      await check("manual " + manual, page);
    }
    await chooseTheme(browser, "system");
  }
  assert.deepEqual(failures, []);
});

const MOTION = `[document.getAnimations().filter(a => a.playState === 'running').length,
  Array.from(document.querySelectorAll('input[type=range]'), r => r.value).join()]`;

test("Every report page holds still under reduced motion", { skip }, async t => {
  const { browser, base } = await staticSite(t, REPO);
  await display(browser, 1366, 768);
  await media(browser, "light", "no-preference");
  await show(browser, base, PAGES[0]);
  const moving = await browser.evalOrNull(MOTION);
  await new Promise(resolve => setTimeout(resolve, 2 * SETTLE_MS));
  assert.notDeepEqual(await browser.evalOrNull(MOTION), moving, PAGES[0] + " replays when motion is allowed");
  await media(browser, "light", "reduce");
  for (const page of PAGES) {
    await show(browser, base, page);
    const before = await browser.evalOrNull(MOTION);
    await new Promise(resolve => setTimeout(resolve, 2 * SETTLE_MS));
    const after = await browser.evalOrNull(MOTION);
    assert.equal(after[0], 0, page + " runs an animation");
    assert.equal(after[1], before[1], page + " moved its replay");
  }
});
