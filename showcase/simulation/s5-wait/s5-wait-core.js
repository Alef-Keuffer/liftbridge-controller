(function (root) {
  "use strict";

  // SPEC.md, section 2.2.
  const CROSSING_TIME = 10000;
  const BOAT_WAIT_LIMIT = 30000;

  const at = (run, line) => run.lines.findIndex(([, l]) => l === line);
  const between = (run, start, end) => run.lines[at(run, end)][0] - run.lines[at(run, start)][0];

  // The captured lines from T5 (BarriersDown) to T14 (Motor(Raise)), as indices into run.lines.
  function stretch(run) {
    return { from: at(run, "In(Road, BarriersDown)"), to: at(run, "Out(Span, Motor(Raise))") };
  }

  // Implements: AS4. How long the car stayed on the span, in ms of the capture.
  const carStay = run => between(run, "In(Road, SpanOccupied)", "In(Road, SpanClear)");

  // Implements: P4. How long the boat waited at the approach for the green, in ms of the capture.
  const boatWait = run => between(run, "In(River, ApproachOccupied)", "Out(River, Signal(Green))");

  // P1's three conditions, read from a Bridge snapshot: shown, never judged (D8).
  function p1Clauses(state) {
    return [
      { text: "Road light red", holds: state.roadLight === "red" },
      { text: "Barriers confirmed down", holds: state.barriers === "down" },
      { text: "Span clear", holds: state.car === "clear" },
    ];
  }

  // P1 constrains the bridge whenever the span's position is not down.
  const p1Applies = state => state.span !== "down";

  // What each line of the stretch shows, keyed by its log line.
  const NOTES = {
    "In(Road, BarriersDown)": "T5: the barriers are down, but the car is still on the span. " +
      "The road keeps the span and waits in WaitingClear (A1, D11).",
    "Out(Road, StopTimer)": "The barriers confirmed in time, so the road stops BARRIER_TIME. " +
      "It still keeps the span: the car has not left.",
    "In(Road, SpanClear)": "T6: the car drives off the span. Every P1 condition now holds.",
    "Out(Road, Release)": "Only now does the road give the span back (D11). P1 is decided here, " +
      "in the road controller, which sees the barriers and the car sensor.",
    "Out(Span, Motor(Raise))": "T14: the span controller raises the span. The span is no longer down, " +
      "so P1 applies, and it holds: road red, barriers down, span clear.",
  };

  const api = { CROSSING_TIME, BOAT_WAIT_LIMIT, stretch, carStay, boatWait, p1Clauses, p1Applies, NOTES };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WaitCore = api;
})(this);
