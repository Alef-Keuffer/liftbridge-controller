# Guided demonstration

Build the offline report ([Review the report offline](../build/README.md))
and open [Demonstration](http://127.0.0.1:8293/demonstration/). The page
stays outside the Pages artifact until release.

The route is for presenting the project aloud (grader experience, Q1, Q27,
Q28, Q38, Q47, Q47a). Eight stops open existing pages in a frame:

1. S1 at `In(River, ApproachOccupied)`: a car crosses, then a boat gets an opening.
2. S5 at `In(Road, BarriersDown)`: a car on the span holds the opening.
3. S3, run 8, at `In(River, Timeout)`: the race at the give-up.
4. S14 at `Out(Span, Motor(Raise))`: the unconfirmed raise, then the alarm.
5. S20 at its second `In(Road, BarriersDown)`: the S5 wait during three openings.
6. Compare, S3 run 8: the three languages against one expected log.
7. Model checking, BrokenBarriers at its mutated action: TLC's counterexample.
8. Process, corrections: human decisions and corrections of agent work.

A scenario stop finds its line in the captured Ada/SPARK run, the default
implementation, so a new capture keeps each stop at its event. The stop
buttons, Previous and Next, PageUp and PageDown (a presentation clicker)
jump to or skip any stop; the address keeps it as `#stop=<id>`. Each stop
keeps its frame, so returning to it, Back from Open page ↗ and reload resume
at the scenario, implementation, run and step it was left at. Inspection
happens inside the stop's page, which returns to the same step. A stop's page
shows without its own site header and footer, and opens with the whole
bridge in view. Presenter
notes, hidden by default, give the point to communicate, the ids, the
evidence to inspect and a likely question. The theme picker also sets each
frame's theme.

Run `node --test showcase/demonstration/browser.test.js` for the rehearsal:
it opens every stop at 1366×768 in both themes from the offline build with
external requests blocked, checks each start, the notes and the layout, and
resumes S14, S5 after inspection and S3 after a run pick and a reload. It
also opens every stop at 1366×768 and 390×844 in both themes and checks
that one site header shows and the whole bridge is in view.
