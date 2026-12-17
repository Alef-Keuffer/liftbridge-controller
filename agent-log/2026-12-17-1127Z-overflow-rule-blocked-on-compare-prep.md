# Overflow and placeholder rules blocked on a preparation for site/compare.html

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `implement` (user skill), the project skill `run-waves` (`.claude/skills/run-waves/ticket-thread.md`)
- **Goal:** #472, the page lint's overflow, placeholder and generated-content rules, with the fixes for defects 10 and 13 (site polish, Q4, Q11a)
- **Context given:** #472, `docs/grilling/2026-12-17-site-polish-checks.md`, `showcase/build/lint/`, the S3 race and Verification pages
- **Prompt (summary):** implement #472 as test driver and open its pull request; a launched ticket thread that needs a file outside its folders files a preparation and stops.
- **Outcome:** blocked on #488. The drafted overflow rule found, at the full Q47b viewport set, `simulation/s3-race/index.html` (the ticket's own defect 10) and `site/compare.html` (458 px wide at 390 px), which is outside the ticket's folders. Filed #488 for `site/compare.html` and linked #472 to it. The rules were dropped so the fresh thread redoes them on top of #488; the probe results, including that defect 13 does not reproduce once the page and its requests have loaded, are in a comment on #472.
