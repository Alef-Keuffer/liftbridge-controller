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
  page size; only `devicePixelRatio` changes. Density is tested apart from
  the layout space.
- **Keyboard**: at 390×844 and 1366×768, 25 presses of Tab reach at least one
  control on each page, and every control reached shows an outline or a box
  shadow.
- **Themes**: in system light, system dark, manual dark over a light system
  and manual light over a dark system, at 1366×768, the page takes the theme,
  text reaches 4.5:1 (3:1 when large), diagram labels reach 4.5:1 against
  their boxes, and diagram lines reach 3:1 against the page.
- **Reduced motion**: with `prefers-reduced-motion: reduce`, no animation runs
  and no replay slider moves by itself.

## Results

Run on 2026-12-17 at `de559a1`, in Chrome through `showcase/build/harness.js`.

| Configuration | Layout | Bridge, event and controls together | Result |
| --- | --- | --- | --- |
| 360×740 | pass | not checked (phone) | pass |
| 390×844 | pass | not checked (phone) | pass |
| 1366×650 | pass | pass | pass |
| 1366×768 | pass | pass | pass |
| 1440×900 | pass | pass | pass |
| 1920×1080 | pass | pass | pass |
| 2560×1600 | pass | pass | pass |
| 1728×1117 at 2× | pass | pass | pass |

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
