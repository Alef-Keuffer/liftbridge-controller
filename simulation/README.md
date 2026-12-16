# Simulation prototype

Run `python3 -m http.server 8294 --bind 127.0.0.1` from the repository root.
Open [Simulation](http://127.0.0.1:8294/simulation/) or
[Overview](http://127.0.0.1:8294/overview/) for comparison. Stop with Ctrl+C.
Both prototypes stay outside the Pages artifact.

This view uses Ada/SPARK’s captured S5, run 1. Full player opens the existing
scenario and implementation picker. Tab to Step and press Enter repeatedly,
or select any log line. At BarriersDown the car remains on the span (T5).
Step past StopTimer to SpanClear (T6). The highlighted row shows the
transition from the captured alignment. Other rows retain the last target.
Intermediate positions illustrate movement only.

Play uses the player's shortened waits. Inspect source pauses on the matched
expected line and shows any corresponding transitions in the captured SPEC.md.
Close or Escape leaves the same event selected. Replay starts paused in both
motion settings. Run `node --test --test-name-pattern=Simulation pages/browser.test.js`
for the browser checks.
