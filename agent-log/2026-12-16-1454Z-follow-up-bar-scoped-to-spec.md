# Follow-up ticket bar scoped to the spec, ending with the freeze on 2026-12-18

- **Who:** Alef Keuffer; no bridge role (agent-rule docs only)
- **Tools:** Claude Code, Claude Opus 5.5; skills `implement` and `writing-for-agents` (user skills, no prefixed name), `mattpocock-skills:code-review`
- **Goal:** #336, bring the agent-facing rules in line with the ADR-0012 amendment of 2026-12-16
- **Context given:** issue #336, `docs/adr/0012-tla-model-and-safety-only-checker.md` (amendment), `AGENTS.md`, `docs/agents/triage-labels.md`
- **Prompt (summary):** `/implement #336`.
- **Outcome:** accepted, after review fixes (dropped a repeated end date, added this verdict). `AGENTS.md`'s "Spec freeze" and "Follow-up ticket bar" rules and the "Follow-up ticket bar" section of `docs/agents/triage-labels.md` now state the bar's scope (`SPEC.md`, `TEST.md`, `scenarios/`, `model/`, `safetycheck/`), its end on 2026-12-18, and point to the amendment. A repo-wide search found no other wording stating the bar as covering every ticket (ADR-0012's rule 4 stays as history, amended in place). Python tests pass; ruff was not available locally, and no Python file changed. No spec ids served.
