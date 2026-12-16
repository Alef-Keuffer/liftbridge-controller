# /plan-waves skill and nextwave.py --apply

- **Who:** Alef Keuffer; no bridge role (shared tooling)
- **Tools:** Claude Code, Claude Opus 5.5; skills `implement` and `tdd` (user skills in `~/.claude/skills/`, no plugin namespace), `writing-for-agents` (user skill), `mattpocock-skills:code-review`
- **Goal:** #372, the `/plan-waves` skill and `nextwave.py --apply`
- **Context given:** issue #372; Q11, Q12 and Q13 of `docs/grilling/2026-12-16-wave-launcher.md`; `tools/nextwave/`; *Blocking* in `docs/agents/issue-tracker.md`
- **Prompt (summary):** `/implement #372`.
- **Outcome:** accepted. `nextwave.py --apply 365:364,368:367` adds each accepted blocker link through the `blocked_by` dependencies API and reports a link already there without writing it; malformed links fail before any write. Five offline tests drive it through a fake `gh` shaped on a recorded `blocked_by` reply. A live run of `--apply 373:372` printed `already there` and wrote nothing. The skill is at `.claude/skills/plan-waves/SKILL.md`, with `.agents/skills/plan-waves` a symlink to it for Codex. It writes the `Writes:` lines into the ticket bodies, checks them with `nextwave.prediction`, and proposes the Q12 options for overlaps and a preparation ticket for hotspots. `./check` passes. The skill has not been run on a real selection in this session: that run edits ticket bodies on GitHub, so it is left to Alef. Nothing copied from the airlock.
