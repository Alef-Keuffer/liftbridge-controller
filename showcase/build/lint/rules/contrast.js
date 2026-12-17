"use strict";

// Fails on visible text below WCAG AA contrast against what is painted behind it: 4.5:1, or 3:1 for large text.
// Site polish, Q4
const AA = 4.5;
const AA_LARGE = 3;
const LARGE_PX = 24;
const LARGE_BOLD_PX = 18.66;
const BOLD = 700;

// Runs in the page; returns [{ text, fg, bg, ratio, needed }] for each failing element.
function audit(AA, AA_LARGE, LARGE_PX, LARGE_BOLD_PX, BOLD) {
  const SHAPES = "rect, path, circle, ellipse, polygon, polyline";
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TITLE", "DESC", "title", "desc", "style", "script"]);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ink = canvas.getContext("2d", { willReadFrequently: true });

  // Chrome may report a computed color in any CSS syntax; painting it reads back sRGB.
  function rgba(css) {
    if (!css || css === "none" || css === "transparent" || css.startsWith("url(")) return null;
    ink.clearRect(0, 0, 1, 1);
    ink.fillStyle = "#000";
    ink.fillStyle = css;
    ink.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ink.getImageData(0, 0, 1, 1).data;
    return a ? { r, g, b, a: a / 255 } : null;
  }
  const withAlpha = (c, a) => (c && a < 1 ? { ...c, a: c.a * a } : c);
  const over = (top, under) => ({
    r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a),
    b: top.b * top.a + under.b * (1 - top.a), a: 1,
  });
  const channel = (v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const luminance = (c) => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
  const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

  const fillOf = (shape) => {
    const s = getComputedStyle(shape);
    return withAlpha(rgba(s.fill), Number(s.fillOpacity) * Number(s.opacity));
  };
  const covers = (el, x, y) => {
    const r = el.getBoundingClientRect();
    return r.width && r.height && r.left <= x && x <= r.right && r.top <= y && y <= r.bottom;
  };
  // SVG paints later siblings over earlier ones, so a label's box is a sibling shape, not an ancestor.
  function siblingFill(node, x, y) {
    for (let s = node.previousElementSibling; s; s = s.previousElementSibling) {
      if (!(s instanceof SVGElement) || !s.checkVisibility()) continue;
      const shapes = [...(s.matches(SHAPES) ? [s] : []), ...s.querySelectorAll(SHAPES)].reverse();
      for (const shape of shapes) {
        const fill = shape.checkVisibility() && covers(shape, x, y) ? fillOf(shape) : null;
        if (fill) return fill;
      }
    }
    return null;
  }
  function layers(el, x, y) {
    const found = [];
    for (let node = el; node; node = node.parentElement) {
      const own = node instanceof SVGElement ? (node.matches(SHAPES) ? fillOf(node) : null)
        : rgba(getComputedStyle(node).backgroundColor);
      if (own) found.push(own);
      if (own?.a === 1) return found;
      if (node instanceof SVGElement || node.parentElement instanceof SVGElement) {
        const fill = siblingFill(node, x, y);
        if (fill) found.push(fill);
        if (fill?.a === 1) return found;
      }
    }
    return found;
  }
  const exempt = (el) => el.closest("[aria-disabled='true'], :disabled");
  const opacity = (el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };

  const elements = new Set();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const el = t.parentElement;
    if (el && t.data.trim() && !SKIP.has(el.tagName) && !el.closest("svg title, svg desc")) elements.add(el);
  }
  const failing = [];
  for (const el of elements) {
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height || exempt(el)
      || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) continue;
    const s = getComputedStyle(el);
    const fgCss = el instanceof SVGElement && !(el instanceof SVGForeignObjectElement) ? s.fill : s.color;
    const fg = withAlpha(rgba(fgCss), opacity(el));
    if (!fg) continue;
    const bg = layers(el, box.left + box.width / 2, box.top + box.height / 2)
      .reduceRight((under, top) => over(top, under), { r: 255, g: 255, b: 255, a: 1 });
    const shown = over(fg, bg);
    const [hi, lo] = [luminance(shown), luminance(bg)].sort((a, b) => b - a);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const px = parseFloat(s.fontSize);
    const needed = px >= LARGE_PX || (px >= LARGE_BOLD_PX && Number(s.fontWeight) >= BOLD) ? AA_LARGE : AA;
    if (ratio < needed) {
      failing.push({ text: el.textContent.trim().replace(/\s+/g, " ").slice(0, 40), fg: hex(shown), bg: hex(bg), ratio, needed });
    }
  }
  return failing;
}

async function check({ browser }) {
  const failing = await browser.evalOrNull("(" + audit + ")(" + [AA, AA_LARGE, LARGE_PX, LARGE_BOLD_PX, BOLD] + ")");
  if (!failing) return ["the contrast audit did not run"];
  return [...new Set(failing.map((f) => JSON.stringify(f.text) + " " + f.fg + " on " + f.bg + " "
    + (Math.floor(f.ratio * 100) / 100) + ":1, needs " + f.needed + ":1"))];
}

module.exports = { check };
