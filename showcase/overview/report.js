"use strict";

const script = document.currentScript.getAttribute("src").split("?")[0];
const root = script === "report.js" ? "../" : script.replace(/overview\/report\.js$/, "");
const overview = document.getElementById("overview");
const report = overview ? "" : root + "overview/index.html";
document.querySelector("header").innerHTML = `
  <a class="brand" href="${report}#overview">Lift bridge</a>
  <nav aria-label="Report">
    <a href="${report}#overview">Overview</a>
    <a href="${root}specification/index.html">Specification</a>
    <a href="${root}simulation/index.html">Simulation</a>
    <a href="${root}verification/">Verification</a>
    <a href="${root}process/">Process</a>
    <a href="${root}demonstration/">Demonstration</a>
  </nav>
  <select id="theme" aria-label="Theme">
    <option value="system">System theme</option>
    <option value="light">Light mode</option>
    <option value="dark">Dark mode</option>
  </select>`;

function markDestination() {
  const links = document.querySelectorAll("header nav a");
  const current = overview ? location.hash || "#overview" : "";
  const page = path => path.replace(/index\.html$/, "");
  for (const link of links) {
    const here = page(link.pathname) === page(location.pathname) && link.hash === current ||
      link.textContent === document.body.dataset.section;
    if (here) link.setAttribute("aria-current", current ? "location" : "page");
    else link.removeAttribute("aria-current");
  }
}
markDestination();
window.addEventListener("hashchange", markDestination);

const header = document.querySelector("header");
new ResizeObserver(() => document.documentElement.style.setProperty("--header-height", header.offsetHeight + "px"))
  .observe(header);

document.querySelector("footer").innerHTML = `
  <nav aria-label="Tools">
    <a href="${root}site/player.html">Player</a>
    <a href="${root}compare/index.html">Compare logs</a>
    <a href="${root}traceability/">Traceability</a>
    <a href="${root}verification/model.html">Model checking</a>
  </nav>
  <nav aria-label="Captured documents">
    <a href="${root}specification/index.html#src=SPEC.md:1:r">SPEC.md</a>
    <a href="${root}specification/index.html#src=TEST.md:1:r">TEST.md</a>
  </nav>
  <a href="https://alef-keuffer.github.io/liftbridge-controller/classic/">Classic version</a>`;

const theme = document.getElementById("theme");
const system = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const preferred = system.matches ? "dark" : "light";
  document.documentElement.dataset.theme = theme.value === "system" ? preferred : theme.value;
}
function restoreTheme() {
  try {
    theme.value = localStorage.getItem("overview-theme") || "system";
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    theme.value = "system";
  }
  applyTheme();
}
theme.onchange = () => {
  applyTheme();
  try {
    if (theme.value === "system") localStorage.removeItem("overview-theme");
    else localStorage.setItem("overview-theme", theme.value);
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    console.warn("Theme applies to this page only.", error);
  }
};
system.addEventListener("change", applyTheme);
window.addEventListener("pageshow", event => {
  if (event.persisted) restoreTheme();
});
restoreTheme();
