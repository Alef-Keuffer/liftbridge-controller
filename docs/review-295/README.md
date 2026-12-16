# Overview and Simulation review · #295

**Hold rollout.** Both local prototypes are ready for team review. The reader
exercise and both team decisions are pending. Keep the public site unchanged.

[Light views](light.webp) · [Dark views](dark.webp). Each sheet pairs a 360×740
phone viewport with a 1366×768 projector viewport. Read down for Overview,
Simulation at S5 event 8 and the same event with source open.

## Second review pass

Alef found the first pass acceptable and requested another iteration. The
first views are in commit f364ee8. The revised Overview puts the captured
scenario totals for each checker next to the S1 replay. The shared elevation
adds a grid, quay, tower footings and truss details. In Simulation, follow
T5 from the event to the road controller’s path and the actual log. The
phone screenshot shows the controls pinned while reading the log.

## Local observations and revisions

- Overview called two different destinations “Simulation”. **Replay S1** now
  names the full S1 player. **Simulation** in navigation opens the S5 prototype.
- At 360×740 the second S5 message pushed Step down 31 CSS pixels. At 390×844
  it moved at event 18. Reserving a column for the time keeps Step in place.
  On phones, scroll below the controls for the diagram and actual log.
- The Close focus outline crowded the source filename. The filename now
  starts below the button. Closing returns focus to Inspect source at the
  same event.

Chrome viewport checks covered both themes at 360×740, 390×844, 1366×768
and 1440×900. The browser test also steps through S5 at 1366×650.
Main, muted and accent text against the page background measured 13.2, 6.5
and 6.1 to 1 in light mode and 14.5, 9.9 and 8.3 to 1 in dark mode.
Check actual projection and viewing distance in person.

## Team review

Serve the [local prototypes](../../simulation/README.md). Start a new reader
on Overview without explaining the controls. After 30 seconds ask “What did
the team build? Where would you check their results?” Record their words,
the first link they chose and where they found evidence.

On each device, try both themes. Tab through Overview and try the S1 slider.
With reduced motion, check S1 starts still. In Simulation, step to BarriersDown
(T5). Find the car, WaitingClear and the selected log line. Inspect source,
press Escape and continue to SpanClear (T6). Repeat with Close. Check focus,
contrast, movement and readability from the back of the room.

| Device | Light feedback | Dark feedback |
| --- | --- | --- |
| Phone | Pending | Pending |
| Laptop | Pending | Pending |
| 1366×768 projector | Pending | Pending |

Record the reader response, changes and rechecked views here. For each
decision include the reviewers, date and revision reviewed.

- Reader response and evidence path — pending
- Overview team acceptance — pending
- Simulation team acceptance — pending
