# /plan-waves gets an Orchestrated run section

- **Who:** Alef Keuffer, shared tooling (no bridge role)
- **Tools:** Claude Code, Claude Opus 5.5; `implement` (user skill, `~/.claude/skills/implement`), `mattpocock-skills:code-review`, `mattpocock-skills:pr`
- **Goal:** #434, the replan delegate of `/run-waves` resolves overlaps, hotspots and duplicate preparations without asking
- **Context given:** #434; `docs/grilling/2026-12-16-run-waves.md` (Q3, Q6, Q15); `.claude/skills/plan-waves/SKILL.md`; `tools/nextwave/`
- **Prompt (summary):** implement #434 as shared tooling, then open the PR.
- **Outcome:** accepted. A new *Orchestrated run* section in `.claude/skills/plan-waves/SKILL.md`: predict (steps 1 to 3), file `Prep:` tickets for hotspots, fold duplicate preparations into the lower number and move their `blocked_by` links before closing, then link each overlap of one wave, lower number first, and return only the changes. The hand-run steps are unchanged; the intro says an orchestrated run decides for itself. Acceptance run on throwaway issues #438 to #442 (closed afterwards): one overlap linked (439:438), duplicate #441 folded into #440 with its dependent #442 moved, returned in two lines.
- **Where it was wrong:** the first draft linked overlaps before folding duplicates, so the two duplicate preparations, which overlap in one wave, were paired too and would have been linked before one was closed.
- **Caught by:** the acceptance run. The review then narrowed overlaps from `nextwave.py --lint` (any two open tickets, some outside the selection) to step 4's one-wave rule, and closed duplicates with `--duplicate-of`; the acceptance run predates both, and the one-wave rule finds the same overlap there (#438 and #439, both in wave 1).
- **Harness fix:** the section folds duplicates first and finds overlaps after the closures.
