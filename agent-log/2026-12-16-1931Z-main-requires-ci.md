# `main` requires CI through a committed ruleset

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code (Claude Opus 5.5), with the `implement` and `code-review` skills (user skills in `~/.claude/skills`)
- **Goal:** #363, the P0b ticket: a repository ruleset on `main` that requires `ci.yml`'s three jobs, with its JSON committed
- **Context given:** issue #363; Q6, Q21, Q22 and Q23 of `docs/grilling/2026-12-16-parallel-tickets.md`; `.github/workflows/ci.yml`
- **Prompt (summary):** `/implement #363 as test driver`.
- **Outcome:** accepted. The ruleset "main requires CI" (id 29730191) is active on `refs/heads/main`, created with `gh api -X POST repos/Alef-Keuffer/liftbridge-controller/rulesets --input .github/rulesets/main.json`. It has no bypass actors. It requires `safetycheck`, `source-panel` and `site-check` from GitHub Actions (integration 15368), with `strict_required_status_checks_policy: false`. The JSON went in a separate PR. Live checks: a direct push of an empty commit to `main` was rejected with `GH013: Repository rule violations found` ("3 of 3 required status checks are expected"). Throwaway PR #378 added a file that fails ruff; `gh pr merge` refused it ("the base branch policy prohibits the merge") while its checks ran and after `safetycheck` failed, and it was then closed. This entry went in on its own log-only branch through `finishsession.py`, as the live check that a log-only PR still merges itself once CI is green.
