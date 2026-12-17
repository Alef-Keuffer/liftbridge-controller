# Display configurations

`browser.test.js` checks the nine report pages (Overview, Simulation,
Compare, Specification, Model checking, Process, Demonstration, About,
Traceability) in the eight agreed display configurations before release
(#322; grader experience Q47, Q47b, Q48, Q50, Q55). It holds no page of its
own. Run it with `node --test showcase/displays/browser.test.js`; it skips
when no Chrome is found.

## What each check asks

- **Layout**, per configuration: no sideways page scroll, no box that clips
  its content (except text cut with an ellipsis), no two controls drawn over
  each other, and no script error. From 1366 pixels wide, the bridge
  (`#scene`), the event (`#event`) and the controls (`#play`) fit in one
  screen height wherever the page has them.
- **High density**: 1728×1117 at 1× and at 2× gives the same viewport and
  page width, and a page height within 0.2% (text, and the figures sized
  from it, round to device pixels, so a long page drifts more); only
  `devicePixelRatio` changes. Each page is measured once its
  fonts have loaded and its size has held still for four samples 400 ms
  apart, so figures drawn after load (the Specification's Mermaid figures)
  are in place. Density is tested apart from the layout space.
- **Keyboard**: at 390×844 and 1366×768, 25 presses of Tab reach at least one
  control on each page, and every control reached has an outline or a box
  shadow while focused. It does not compare against the control's unfocused
  style.
- **Themes**: in system light, system dark, manual dark over a light system
  and manual light over a dark system, at 1366×768, the page takes the theme,
  text reaches 4.5:1 (3:1 when large), each diagram label reaches 4.5:1
  against the box under its centre (or the page when none is), and in a
  diagram with no background of its own, lines reach 3:1 against the page.
- **Reduced motion**: Overview's replay first moves by itself with motion
  allowed, which shows the check can fail; then, with
  `prefers-reduced-motion: reduce`, no animation runs and no replay slider
  moves by itself on any page. The other checks also run with motion
  reduced, so each page is measured standing still.

Visual regressions are checked through layout, clipping, overlap and
contrast, not by comparing screenshots with a stored baseline: a pixel
baseline would need a library or stored images per configuration, and would
fail on every intended change.

## Results

Run on 2026-12-17 on the commit that adds this folder (on top of `de559a1`),
in Chrome through `showcase/build/harness.js`. Layout is checked in every
configuration; the other checks run in the configurations named in the
second table.

Bridge, event and controls are together on Overview and Simulation, the two
pages that show all three.

| Configuration | Layout | Bridge, event and controls together |
| --- | --- | --- |
| 360×740 | pass | not checked (phone) |
| 390×844 | pass | not checked (phone) |
| 1366×650 | pass | pass |
| 1366×768 | pass | pass |
| 1440×900 | pass | pass |
| 1920×1080 | pass | pass |
| 2560×1600 | pass | pass |
| 1728×1117 at 2× | pass | pass |

| Check | Configurations | Result |
| --- | --- | --- |
| High density | 1728×1117 at 1× and 2× | pass |
| Keyboard access and visible focus | 390×844, 1366×768 | pass |
| Contrast and readable diagrams | 1366×768, four themes | pass |
| Reduced motion | 1366×768 | pass |

The one failure found while drafting the check, the Specification figures'
light-theme boundaries at 2.63:1, was fixed in #452 and is kept as a
regression check by the themes test here and by
`showcase/specification/browser.test.js`.
