# The site for grading ticketed

- **Who:** Alef Keuffer, test driver (Ada) for the showcase; tickets only, no code written
- **Tools:** T3 Code (Claude Code, Opus 5.5), `mattpocock-skills:to-tickets`
- **Goal:** Turn the site-for-grading grilling record into tickets; parent #255.
- **Context given:** [docs/grilling/2026-12-10-site-for-grading.md](../docs/grilling/2026-12-10-site-for-grading.md) and its eight draft tickets, ADR-0015, the #233 tickets as a format model, `docs/agents/issue-tracker.md`.
- **Prompt (summary):** `/to-tickets` on the grilling record; then "small enough for agents to handle comfortably", "whatever works best for agents" for the blocking edges, and yes to a parent issue.
- **Outcome:** accepted. Parent #255 with ten sub-issues, all test driver, `ready-for-agent`, native blocking edges: #256 player fixes; #258 player layout (after #256); #261 controller panel (after #258); #264 model trace layout (after #261); #257 Java and Rust capture; #259 per-language tags (after #257); #265 implementation picker (after #261, #257); #260 compare page (after #257); #262 trace page (after #259); #263 landing page (after #257, #259). Two changes from the record's eight drafts (Q25): model mode (Q22) and the per-language tags (Q8) each became their own ticket, so each fits one agent session; the player tickets stay in a chain because they share the player page.
- **Where it was wrong:** its first `gh issue create` loop passed `--label` and its value as one word, so only the parent was created; the children were then created one command at a time.
- **Caught by:** the `gh` error output.
