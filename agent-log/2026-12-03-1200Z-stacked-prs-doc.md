# Stacked-PR guide for agents

- **Who:** Alef Keuffer; no bridge role (repository tooling)
- **Tools:** Claude Code, Claude Opus 5.5; no skill
- **Goal:** let agents use the `gh stack` extension here as in the LES project repo
- **Context given:** the LES repo's `docs/agents/stacked-prs.md` and its `AGENTS.md` pointer
- **Prompt (summary):** "Can we use the gh stack skill in this repo as in the LES repo?"
- **Outcome:** accepted. Copied `docs/agents/stacked-prs.md` from the LES repo, with the trunk changed from `staging` to `main`, the repo path changed, and the `staging`-only warnings and issue-closing workflow dropped. Added a "Stacked PRs" pointer to `AGENTS.md`, under "Agent skills".
