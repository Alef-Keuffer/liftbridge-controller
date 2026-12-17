"use strict";

// Fails on a link to a file of the site that opens as anything but a page or an image, such as raw
// Markdown or JSON; a download link is exempt. Site polish, Q4, defect 2
const SCAN = `(async () => {
  const urls = new Set();
  for (const a of document.querySelectorAll("a[href]:not([download])")) {
    const url = new URL(a.href);
    url.hash = "";
    if (url.origin === location.origin && url.href !== location.href.split("#")[0]) urls.add(url.href);
  }
  const found = [];
  for (const url of urls) {
    const type = await fetch(url, { method: "HEAD" }).then((r) => (r.headers.get("content-type") || "none").split(";")[0], () => "a failed request");
    if (type !== "text/html" && !type.startsWith("image/")) found.push(url + " opens as " + type + ", not a page");
  }
  return found;
})()`;

async function check({ browser }) {
  return (await browser.evalOrNull(SCAN)) || ["could not scan the page"];
}

module.exports = { check };
