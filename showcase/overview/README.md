# Overview prototype

From the repository root run `python3 -m http.server 8293 --bind 127.0.0.1`
and open [Overview](http://127.0.0.1:8293/overview/). Stop with Ctrl+C.
Serve the root so the page can read the existing capture and open the
current simulation and comparison pages. Pages publishes neither this
directory nor the preview command.

Choose Ada/SPARK, Java or Rust above the replay; Ada/SPARK is selected first
(grader experience, Q38). Pause or use the slider's arrow keys to inspect an event. S1 starts still
at the first Raised report under reduced motion. Playback uses the existing
player's shortened long waits at 5×. Intermediate heights and angles
illustrate movement only. The car and boat mark occupied sensor zones.

The Process examples cite reviewed main at f0df2e7. Check the linked excerpts
again before changing that revision. Capture links follow the run metadata.
Run `node --test --test-name-pattern=Overview showcase/overview/browser.test.js` for the
local browser checks.

Assessment maps each criterion and deliverable of the brief to its page and
evidence, without grades or weights (grader experience, Q4), and links to [About this site](../about/).

For a self-contained presentation and its Chrome check, see [Review the report offline](../build/README.md).
In that build, follow Replay S1, then open the
[captured Ada and SPEC tabs](http://127.0.0.1:8293/site/player.html?run=s1_main#step=5&src=SPEC.md:61:r;ada/src/system/road_controller.adb:92:c&tab=1).
Check the highlighted Ada, select SPEC.md for its diagrams and go to the
last event of S1.
