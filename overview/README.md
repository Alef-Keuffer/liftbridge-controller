# Overview prototype

From the repository root run `python3 -m http.server 8293 --bind 127.0.0.1`
and open [Overview](http://127.0.0.1:8293/overview/). Stop with Ctrl+C.
Serve the root so the page can read the existing capture and open the
current simulation and comparison pages. Pages publishes neither this
directory nor the preview command.

Pause or use the slider's arrow keys to inspect an event. S1 starts still
at the first Raised report under reduced motion. Playback uses the existing
player's shortened long waits at 5×. Intermediate heights and angles
illustrate movement only. The car and boat mark occupied sensor zones.

The Process examples cite reviewed main at f0df2e7. Check the linked excerpts
again before changing that revision. Capture links follow the run metadata.
Run `node --test --test-name-pattern=Overview overview/browser.test.js` for the
local browser checks.

For a self-contained presentation and its Chrome check, see [Review the report offline](../pages/README.md).
