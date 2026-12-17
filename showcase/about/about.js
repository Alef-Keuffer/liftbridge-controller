"use strict";

const repo = "https://github.com/Alef-Keuffer/liftbridge-controller";

// ADR-0016.
const revision = document.querySelector("[data-revision]").dataset.revision;
document.getElementById("process").href = repo + "/commit/" + revision;
for (const link of document.querySelectorAll("a[data-process]")) {
  link.href = repo + "/blob/" + revision + "/" + link.dataset.process;
}

async function load() {
  const response = await fetch("../site/runs/summary.json");
  if (!response.ok) throw new Error("summary.json unavailable");
  const { sha, date, implementations } = await response.json();
  const capture = document.getElementById("capture");
  capture.href = repo + "/commit/" + sha;
  capture.textContent = date + " / " + sha.slice(0, 7);
  document.getElementById("commands").replaceChildren(...implementations.map(({ name, command }) => {
    const item = document.createElement("li");
    const code = document.createElement("code");
    code.textContent = "cd " + name + " && " + command.text;
    item.append(SourceCore.languageName(name) + ": ", code);
    return item;
  }));
}

load().catch(error => {
  document.getElementById("capture").textContent = "unavailable (" + error.message + ")";
});
