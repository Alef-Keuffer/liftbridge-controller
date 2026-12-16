// The Traceability page's pure logic, over the capture's ids.json (ADR-0015, Grader experience Q17, Q45).
(function (root) {
  "use strict";

  const SourceCore = typeof module === "object" && module.exports ? require("../site/source-core.js") : root.SourceCore;

  // The ids among `ids` that a search shows, in their order. Each word of the query is
  // a whole id (that id alone), a kind's letters (every id of that kind, AS apart from A)
  // or the start of an id ("T3" when no T3 exists). No word: every id.
  function matching(query, ids) {
    const words = query.toUpperCase().split(/[\s,;]+/).filter(Boolean);
    if (!words.length) return ids;
    const known = new Set(ids);
    const shows = (id) => words.some((w) => (known.has(w) ? id === w
      : /^(AS|[A-Z])$/.test(w) ? SourceCore.kindOf(id) === w : id.startsWith(w)));
    return ids.filter(shows);
  }

  // An id's evidence: per language of ids.json's kinds, in their order, the kinds that
  // cite the id, each with its locations precise before unit-level; a language citing
  // it nowhere keeps no kinds. `lines` are the captured Ada lines that exercise it;
  // `verifiedBy` the unit tests, proofs and TLA+ actions that cite it.
  function evidence(index, id) {
    const where = index.ids[id] || {};
    const languages = [...new Set(index.kinds.map((k) => k.language))];
    const ranked = (list) => list.filter((l) => l[2] !== "unit").concat(list.filter((l) => l[2] === "unit"));
    return {
      groups: languages.map((language) => ({
        language,
        kinds: index.kinds.filter((k) => k.language === language && (where[k.key] || []).length)
          .map(({ key, label }) => ({ key, label, locations: ranked(where[key]) })),
      })),
      lines: index.lines[id] || [],
      verifiedBy: SourceCore.verifiedBy(index, id),
    };
  }

  // Simulation at a captured line, in the player's bookmark form (Grader experience, Q50).
  const simulationHref = (name, file, n) => "../simulation/index.html" + SourceCore.playerHref(name, file, n).slice("player.html".length);

  const stepLabel = (name, file, n) =>
    [name.split("_")[0].toUpperCase(), SourceCore.runLabel(name, file), "line " + n].filter(Boolean).join(" ");

  // One field of the hash, decoded; null when absent or malformed. The inspector's own
  // src= and tab= stay as SourceCore encodes them, so fields are split by hand.
  function field(hash, key) {
    const found = hash.split("&").find((f) => f.startsWith(key + "="));
    if (!found) return null;
    try {
      return decodeURIComponent(found.slice(key.length + 1));
    } catch (e) {
      if (e instanceof URIError) return null;
      throw e;
    }
  }

  // The hash with field `key` set to `value`, last; an empty value removes it.
  function withField(hash, key, value) {
    const kept = hash.split("&").filter((f) => f && f !== key && !f.startsWith(key + "="));
    if (value) kept.push(key + "=" + encodeURIComponent(value));
    return kept.join("&");
  }

  const api = { matching, evidence, simulationHref, stepLabel, field, withField };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TraceCore = api;
})(this);
