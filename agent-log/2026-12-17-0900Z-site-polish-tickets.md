# Site polish tickets

- **Who:** Alef Keuffer, test driver (Ada/SPARK owner's showcase, ADR-0015)
- **Tools:** Claude Code with Claude Opus 5.5 in T3 Code; skill `to-tickets` (user skill)
- **Goal:** Turn the site polish checks record into tickets that run in parallel as far as possible.
- **Context given:** the [site polish checks record](../docs/grilling/2026-12-17-site-polish-checks.md); `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`; where the shared navigation, report styles, offline label and Mermaid rendering live.
- **Prompt (summary):** `/to-tickets` on the record; then "can't we do preparation now?", a parent issue, and Team and Practices drafted by an agent.
- **Outcome:** accepted. Parent #463 with sub-issues #464–#473, all `ready-for-agent`; wave 1 (#470–#473) blocked by #464 and #465 through native dependencies. The record gains Q11a: one preparation ticket for every shared-module change, two tickets merged to keep each in its own folders, defect 18 split from 17, and 17 drafted by an agent for Alef's review. No code changed and nothing was copied from the airlock.
- **Where it was wrong:** the first breakdown kept Q11's ten tickets, with old tickets 3 and 5 both editing shared modules, and old tickets 3 and 8 both editing Traceability.
- **Caught by:** Alef's "can't we do preparation now?", then a check of which files each fix touches.
- **Harness fix:** none.
