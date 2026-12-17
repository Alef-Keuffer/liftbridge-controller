# The presenting laptop, prepared for the demonstration

- **Who:** Alef Keuffer, test driver (Ada/SPARK owner; the showcase belongs to this role, ADR-0015)
- **Tools:** T3 Code with Claude Code (Opus 5.5); no skill
- **Goal:** run the "Before: T-30 minutes" checklist of [`showcase/demonstration/SCRIPT.md`](../showcase/demonstration/SCRIPT.md), after PR #475
- **Context given:** SCRIPT.md, its [grilling record](../docs/grilling/2026-12-17-demo-script.md), `site/serve.py`
- **Prompt (summary):** now that the demo script is merged, prepare for the presentation
- **Outcome:** accepted. At `main` 4104b35: `alr build` in `ada/`; the offline report built into `~/liftbridge-demo` and served on 127.0.0.1:8293; live mode started on 127.0.0.1:8000; the Demonstration rehearsal test passed (1 of 1, 40 s); the S1 variation ran live through `/live` in 13.7 s with no `safetycheck` violation, and was left on the clipboard. The terminal tabs, browser tabs, screen settings and the timed dry run (steps 5, 6, 8 and 9) were left to the presenters. No source, test, build or CI file changed.
