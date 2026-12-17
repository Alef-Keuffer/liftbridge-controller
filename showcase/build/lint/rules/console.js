"use strict";

// Fails on an uncaught exception, a `console.error`, an error log entry, an HTTP error or a failed request.
// Site polish, Q4
function check({ events }) {
  const urls = new Map();
  const problems = [];
  for (const { method, params } of events) {
    if (method === "Network.requestWillBeSent") urls.set(params.requestId, params.request.url);
    else if (method === "Network.responseReceived" && params.response.status >= 400) {
      problems.push("HTTP " + params.response.status + " " + params.response.url);
    } else if (method === "Network.loadingFailed" && !params.canceled) {
      problems.push("failed request " + urls.get(params.requestId) + ": " + params.errorText);
    } else if (method === "Runtime.exceptionThrown") {
      const details = params.exceptionDetails;
      problems.push("exception " + (details.exception?.description || details.text).split("\n")[0]);
    } else if (method === "Runtime.consoleAPICalled" && params.type === "error") {
      problems.push("console.error " + params.args.map((a) => a.value ?? a.description).join(" ").split("\n")[0]);
    } else if (method === "Log.entryAdded" && params.entry.level === "error" && params.entry.source !== "network") {
      problems.push("log " + params.entry.text);
    }
  }
  return problems;
}

module.exports = { check };
