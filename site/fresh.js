// fresh: reloads a page that the browser kept from an earlier deploy.
//
// GitHub Pages lets browsers cache every file for 10 minutes, so after a deploy
// a cached page can run against newer files. The Pages workflow stamps each
// page with its deploy (<html data-version>, and ?v= on its own scripts and
// styles) and writes version.json. When version.json names a newer deploy,
// this script refreshes the cached page and reloads it, once per deploy.
// Pages served locally (site/serve.py) carry no stamp, and nothing happens.
"use strict";
(async () => {
  const mine = document.documentElement.dataset.version;
  if (!mine) return;
  try {
    const res = await fetch("version.json", { cache: "no-cache" });
    if (!res.ok) return;
    const { version } = await res.json();
    if (version === mine || sessionStorage.getItem("fresh:reloaded") === version) return;
    sessionStorage.setItem("fresh:reloaded", version); // one reload per deploy, never a loop
    await fetch(location.href, { cache: "reload" });
    location.reload();
  } catch (e) {
    console.warn("fresh: could not check for a newer deploy", e); // the page still works as cached
  }
})();
