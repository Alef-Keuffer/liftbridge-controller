# Model checking

Run `python3 -m http.server 8295 --bind 127.0.0.1` from the repository root
and open [Model checking](http://127.0.0.1:8295/verification/model.html).
Stop with Ctrl+C. The page stays outside the Pages artifact.

The page lists `model/LiftBridge.cfg`'s invariants and properties with the
counts, date and revision of the captured TLC run (`site/runs/model.json`).
Below them it steps through the traces TLC printed for `model/demos/`
(`site/runs/model/`), at their own capture revision: the BoatPasses and
SpanFault witnesses of the unchanged model, and the BrokenBarriers mutant,
whose road controller sends Release before the barriers are down until the
span rises with them up and `Inv_Phys_P1` fails. The model has no time, so
Step, Back, Reset, the slider, ← → Home and End move one action at a time.
The drawing reads only the physical variables; each controller's own and
hardware variables are listed beside it, with the ones the action changed
marked ▸. The address keeps the trace and step, for example
[BrokenBarriers at step 4](http://127.0.0.1:8295/verification/model.html?demo=BrokenBarriers#step=4).
An invariant, property or action opens its captured source in the source
inspector; Close, Escape or Back returns to the same step.

Run `node --test --test-name-pattern="Model checking" showcase/verification/browser.test.js`
for the browser check, which uses the offline build.

# What each verification method establishes

Open [Verification](http://127.0.0.1:8295/verification/) from the same
server. The page maps TEST.md's criteria 1–4 to six methods: expected logs
and bounds, whole-log safety, deterministic unit tests, TLC, GNATprove and
human design review. Each method lists its scope, assumptions, limits,
result at the capture (`site/runs/summary.json`, `model.json`) and evidence.
Below the matrix it quotes D10, D22 and P11 from the captured SPEC.md, links
the five tests criterion 1 requires in each language (found by name in the
captured sources), and counts which allowed S3 order each run matched.

Capture sources open in the source inspector. The review evidence links the
agent-log entries, RETROSPECTIVE.md and ADR-0014 on GitHub at the process
revision 7fadd5e (ADR-0016), so a documentation-only rebuild leaves the page
unchanged. `?method=` keeps the selected method, so Close,
Escape, Back and reload return to it.

Run `node --test --test-name-pattern="Verification methods" showcase/verification/browser.test.js`
for its browser check, which uses the offline build.
