"use strict";

// Site polish, Q5: the screenshots of the site-review skill.
//   node .claude/skills/site-review/screenshots.js OUT
// builds the offline report and writes OUT/<page>/<width>x<height>-<theme>-<tile>.png for every
// page at the eight viewports of grader experience Q47b, in light and dark, one tile per
// TILE_PX of the page's height.
const fs = require("node:fs");
const path = require("node:path");
const { FULL, offlineBuild, eachView } = require("../../../showcase/build/lint/lint.js");

// A tile a reviewer can read without the image being shrunk; a longer page is cut at the last tile.
const TILE_PX = 3000;
const MAX_HEIGHT_PX = 5 * TILE_PX;

// Writes the PNG tiles of each page, viewport and theme under out, and returns their paths
// relative to out, in the order taken.
async function screenshotSite(root, out, sizes = FULL) {
  const cleanups = [];
  const shots = [];
  try {
    await eachView({ after: (f) => cleanups.push(f) }, root, sizes, async ({ browser, page, viewport, theme }) => {
      const scrolled = await browser.evalOrNull("document.documentElement.scrollHeight");
      if (!scrolled) throw new Error("no page height for " + page);
      const height = Math.min(scrolled, MAX_HEIGHT_PX);
      const name = page.replace(/\.html$/, "") + "/" + viewport.width + "x" + viewport.height + "-" + theme;
      for (let y = 0, tile = 1; y < height; y += TILE_PX, tile++) {
        const clip = { x: 0, y, width: viewport.width, height: Math.min(TILE_PX, height - y), scale: 1 };
        const { data } = await browser.send("Page.captureScreenshot",
          { format: "png", captureBeyondViewport: true, clip }, browser.session);
        const shot = name + "-" + tile + ".png";
        fs.mkdirSync(path.join(out, path.dirname(shot)), { recursive: true });
        fs.writeFileSync(path.join(out, shot), Buffer.from(data, "base64"));
        shots.push(shot);
      }
    });
  } finally {
    for (const cleanup of cleanups.reverse()) await cleanup();
  }
  return shots;
}

if (require.main === module) {
  const out = process.argv[2];
  if (!out) {
    console.error("usage: node .claude/skills/site-review/screenshots.js OUT");
    process.exit(2);
  }
  screenshotSite(offlineBuild(), path.resolve(out)).then((shots) => {
    console.log(shots.length + " screenshots in " + out);
  }, (e) => {
    console.error(e);
    process.exit(1);
  });
}

module.exports = { screenshotSite };
