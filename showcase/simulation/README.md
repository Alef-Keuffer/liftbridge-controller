# Simulation

Run `python3 -m http.server 8294 --bind 127.0.0.1` from the repository root.
Open [Simulation](http://127.0.0.1:8294/simulation/) or
[Overview](http://127.0.0.1:8294/overview/) for comparison. Stop with Ctrl+C.
Both stay outside the Pages artifact.

Simulation plays every captured run: pick a scenario, an implementation and,
where a scenario was run several times (S3), the run. The address takes the
player's bookmark form, for example
[S3, Ada/SPARK run 8, line 5](http://127.0.0.1:8294/simulation/?run=s3_give_up_race&log=run8#step=5),
and follows each pick and step. Without `run=` it opens Ada/SPARK's S5.
Changing the implementation or run keeps the event that matched the same
expected line. Full player opens the same run and event.

Step, Back, Reset, the seek slider, ← → Home and End move between lines.
Play waits each captured gap at the chosen speed, a long one shortened.
The drawing follows only commands and sensor reports (D8): after
`Motor(Raise)` the span stays rising until `Raised`, and `Alarm` shows
the alarm (E3). The highlighted row shows the transition from the captured
alignment, with each controller's running timer from its timer lines.
Under the diagram are the line's ids and the expected line it matched,
with any bounds. The verdicts are the capture's own.

Inspect source pauses playback and opens the matched expected line in the
source inspector (overview/inspector.js). At step 0, which matches no expected line,
it is disabled but keeps keyboard focus, and the text under the diagram,
read as its description, says why and that Step enables it. Click an id chip or its ▾ menu to
open linked Markdown, Mermaid diagrams, TLA+ or implementation code at the
cited range, with the capture revision and GitHub permalink; tabs and deep
links (`#step=…&src=…&tab=…`) follow the player's format. Wide screens inspect
side by side; narrow screens use a focused view. Close, Escape or Back returns
to the same scenario, language, run, step and focus without resuming playback.
Replay starts paused in both motion settings.
Run `node --test showcase/simulation/*browser.test.js` for the browser
checks. `replay-ada`, `replay-java` and `replay-rust.browser.test.js` each
play every captured run of one language from the offline build
(`replay-suite.js`). Live runs stay in the player, through site/serve.py.
