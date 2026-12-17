# The comparison table of site/compare.html scrolls in its own box on phones

- **Who:** Alef Keuffer; shared tooling, no bridge role
- **Tools:** Claude Code (Opus 5.5) launched by `/run-waves`; skills `implement` and `pr` (user skills), `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** #488, a preparation for #472's overflow lint rule
- **Context given:** issue #488, `site/compare.html`, `showcase/overview/report.css` (`.table-scroll`), `showcase/overview/polish.browser.test.js`
- **Prompt (summary):** keep `site/compare.html` within the viewport at 360 and 390 px wide, with the table's header still sticky on a laptop.
- **Outcome:** the table sits in a `.table-scroll` box that scrolls sideways only below 700 px, the page's existing breakpoint, so the header stays sticky against the page on wider screens. New `site/compare.browser.test.js` checks both widths with three columns loaded (`s3_give_up_race`, run8) and the sticky header at 1366×768. The `.table-scroll` idea is taken from `report.css`; the rule is written in the page's own `<style>`, as the ticket asks.
- **Where it was wrong:** the first test compared `scrollWidth` with `innerWidth`, which grows with the page under mobile emulation, and used `s1_main`, whose table already fit; it passed before the fix.
- **Caught by:** running the test before the fix (it should have failed).
- **Harness fix:** none; the test now compares with the emulated width.
