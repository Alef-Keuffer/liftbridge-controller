# Traceability

Run `python3 -m http.server 8302 --bind 127.0.0.1` from the repository root
and open [Traceability](http://127.0.0.1:8302/traceability/index.html).
Stop with Ctrl+C. Like Overview and Simulation, it stays outside the Pages artifact.

The page lists every id of SPEC.md and TEST.md from the capture's
`site/runs/ids.json`. Each id shows where SPEC.md, the TLA+ model and each
language cite it: code first, precise locations before unit-level ones
(greyed), then SPARK proofs and unit tests. Below are the captured
Ada/SPARK log lines that exercise it. A line inside an expected log's `…`
gap matched no expected line, so it carries no id and is listed under none.
An id no captured line exercises says so and names what cites it instead.
The counts are evidence, not verdicts; each run's verdicts stay in Simulation.
Each kind of id (Journeys, Properties, …) collapses to a summary row with its
counts and expands on click; a search, or a deep link such as `#id-P4` or
`#at-P4.3`, expands the groups it shows and lands below the sticky search bar.

Find ids takes whole ids (`P1 T5 T6`), a kind (`T`, `AS`) or the start of an
id (`T3` finds T30 to T35 only when no T3 exists). The search is kept in the
address, for example [P1, T5 and T6](http://127.0.0.1:8302/traceability/index.html#q=P1%20T5%20T6).
A captured line opens Simulation at that run and event; Back returns to the
same line with keyboard focus. In Simulation, an id chip's ▾ menu leads back
here with "Evidence for …", focused on the same line when it is an Ada/SPARK one.

A location opens the source inspector (overview/inspector.js): side by side on
wide screens, focused on narrow ones; Close, Escape or Back return focus.
"Ada, Java, Rust" opens the three implementations side by side. Classic
trace bookmarks (`trace.html#src=T5:1:s&tab=0`) keep their hash here.

    node --test showcase/traceability/trace-core.test.js
    node --test --test-name-pattern=Traceability showcase/traceability/browser.test.js
