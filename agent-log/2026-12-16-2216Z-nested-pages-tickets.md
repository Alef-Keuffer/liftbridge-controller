# Tickets for the nested pages record: the Pages trigger and the walker sweep

- **Who:** Alef Keuffer; no bridge role (ticket planning for the Showcase tooling)
- **Tools:** T3 Code, Claude Code, Opus 5.5; `to-tickets` (user skill)
- **Goal:** turn the [nested pages record](../docs/grilling/2026-12-16-nested-pages.md) handoff into issues
- **Context given:** the nested pages record, #409, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`
- **Prompt (summary):** `/to-tickets` on the nested pages record.
- **Outcome:** accepted. #412 (deploy Pages on every Showcase change, Q5 and Q6) and #413 (prep: every shared Showcase walker reaches a page at any depth, Q1–Q3), both test driver, `ready-for-agent`, assigned. #413 blocks #309–#313 and #318 as native dependencies. #413 also lists `sections()` in `showcase/build/offline.py` as a known case: it finds a section only by a top-level page.
- **Where it was wrong:** it proposed an edge between the sweep and #409 over `offline.py`, though #409 had already merged as #411.
- **Caught by:** the user said #409 was merged; `gh` and the merged `offline.py` confirmed it.
