// GitHub Pages lets browsers cache every file for 10 minutes, so after a deploy
// a cached page can run against newer files.
"use strict";
(async () => {
  const mine = document.documentElement.dataset.version;
  if (!mine) return;
  try {
    const res = await fetch("version.json", { cache: "no-cache" });
    if (!res.ok) return;
    const { version } = await res.json();
    if (version === mine || sessionStorage.getItem("fresh:reloaded") === version) return;
    sessionStorage.setItem("fresh:reloaded", version);
    await fetch(location.href, { cache: "reload" });
    location.reload();
  } catch (e) {
    console.warn("fresh: could not check for a newer deploy", e);
  }
})();
