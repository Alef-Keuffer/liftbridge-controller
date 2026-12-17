# Report checked in eight display configurations

- **Who:** Alef Keuffer, test driver (Ada/SPARK owner; showcase under ADR-0015)
- **Tools:** T3 Code with Claude Code (Claude Opus 5.5); `implement` (user skill), `code-review` (user skill), `pr` (user skill); `.claude/skills/run-waves/ticket-thread.md`
- **Goal:** #322, Showcase 32/34: check accessibility and layouts in eight display configurations
- **Context given:** issue #322 and the draft check posted on it by the earlier blocked session, grader experience Q47, Q47b, Q48, Q50, Q55, ADR-0015, ADR-0016, `showcase/build/harness.js`
- **Prompt (summary):** implement #322 as test driver and open its pull request; skip the final `./check` and implementation command and run only targeted tests.
- **Outcome:** accepted for review. New `showcase/displays/browser.test.js` checks the nine report pages at 360×740, 390×844, 1366×650, 1366×768, 1440×900, 1920×1080, 2560×1600 and 1728×1117 at 2× for sideways scroll, clipping, overlapping controls and script errors, and keeps bridge, event and controls in one screen from 1366 wide. It also checks high density apart from layout space, keyboard reach and visible focus, contrast and diagram readability in system and manual light and dark, and reduced motion. `showcase/displays/README.md` records the results per configuration; all twelve tests pass. The test was copied from the issue comment; its two narration comments were removed. Nothing outside the folder changed; no SPEC or TEST id is served.
- **Verification:** `node --test showcase/displays/browser.test.js` passed (12 of 12). As asked, the final `./check` and the implementation commands were not run; only this test file was run while iterating.
- **Where it was wrong:** the draft passed a diagram label if it reached 4.5:1 against any box in the figure, not the box under it, and its reduced-motion test never showed it could fail. The first README claimed more than the checks measured (focus, diagram lines, per-configuration results) and named the parent commit as the one tested.
- **Caught by:** the code-review Spec and Standards sub-agents.
- **Harness fix:** none; the label is now measured against the box under its centre, and the reduced-motion test first sees Overview move with motion allowed.
