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

The Verification landing page, `index.html`, is a stub until #307
explains what each verification method establishes there.
