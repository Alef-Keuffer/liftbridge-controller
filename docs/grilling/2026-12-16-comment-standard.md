# Grilling record: a comment standard and one comment sweep of the Showcase site

Held on 2026-12-16 with `/grill-with-docs` in T3 Code (Claude Code, Opus 5.5), on running the pstack `comment-sicko` agent (`cursor/plugins`, `pstack/agents/comment-sicko.md`) over the Showcase redesign, and on a coding standard that makes repeated sweeps unnecessary. Cite its questions as "comment standard, Q1". The vocabulary is in [GLOSSARY.md](../../GLOSSARY.md); the follow-up ticket bar and the spec freeze are in [ADR-0012](../adr/0012-tla-model-and-safety-only-checker.md).

**The problem.** The Showcase code in `site/` and `pages/` (#295–#300 merged, #301–#324 open) is heavily commented: `site/source-core.js` has 232 comment lines in 777, `site/source.js` 68 in 475. Most comments narrate what the code does or cite grilling questions in prose. No coding standard covers comments: there is no `CODING_STANDARDS.md`, and `AGENTS.md` only requires the `Implements:` and `Verifies:` traceability tags. The comment-sicko's keep list would delete those tags, and the follow-up ticket bar, read literally, forbids a ticket for a comment sweep or a refactor.

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | The sweep covers `site/` and `pages/`, tests included. It excludes `site/runs/` (captured copies), `pages/vendor/` (third-party), `tracecheck/` (copied unchanged from the airlock) and the three implementations. | |
| Q2 | `Implements: <id>` and `Verifies: <id>` comments join the keep list, as bare id lines with no prose. | AGENTS.md requires them. |
| Q3 | A citation of an ADR, grilling question or issue survives only as a bare pointer, and only where the code enforces a decision a reader would otherwise undo. The narration around it goes. | The comment-sicko's "issue or RFC links" exception, applied to this repo's records. |
| Q4 | The sweep runs once, now, on `main`'s `site/` and `pages/`, before #301–#324, so those tickets start from clean code and the new standard. | Rejected: one sweep at release (#324). |
| Q5 | The standard is a **Comments** subsection of root `AGENTS.md`. | No `CODING_STANDARDS.md` exists; every agent and the `/code-review` Standards pass already read `AGENTS.md`. |
| Q6 | CI checks only the mechanical cases. For Python, `ruff.toml` adds `ERA001` (commented-out code), `FIX001`–`FIX004` (TODO, FIXME, XXX, HACK) and `PGH004` (blanket `noqa`). For JavaScript, one `node --test` file in `site/` fails on `TODO\|FIXME\|XXX\|HACK` and on comment lines that look like code (ending in `;`, `{` or `}`) in `site/*.js`; it adds no library. Narration is left to review. | Rejected: a comment-density threshold (noise), and an LLM sweep in CI (cost, nondeterminism, an API secret). |
| Q7 | The follow-up ticket bar applies only to follow-ups that would change `SPEC.md`, `TEST.md`, `scenarios/`, `model/` or `safetycheck/`. Site, tooling, refactor and other docs tickets go through normal triage. | The bar (spec hardening, Q3) answered follow-ups on the spec and the checker (#76 spawning #82–#86); its wording covered every ticket. Amends ADR-0012. |
| Q8 | The work is split: one pull request with the `AGENTS.md` rule, the CI check and the comment deletions only; one ticket for every `MUST KILL` refactor the sweep flags, behaviour-preserving, with every existing test passing unchanged. | Deletions rarely conflict with the 24 queued Showcase tickets; renames and extractions in `site/source-core.js` and its neighbours would. |
| Q9 | The follow-up ticket bar and the spec freeze end on 2026-12-18, after the presentation on 2026-12-17. From then on, a change to any file goes through normal triage and review. ADR-0012's design rules stay: TLC before a state-machine change, no timer for causality, and `safetycheck/` safety-only. | Amends ADR-0012. |
| Q10 | The **Comments** subsection reads as below. | |

The **Comments** subsection agreed in Q10:

> ### Comments
>
> Write a comment only for:
> - a license header;
> - behaviour forced by something outside the repo (browser, platform, library, protocol) that the code cannot make obvious;
> - a public contract: an exported function's inputs, outputs and errors;
> - a traceability id (`Implements:`, `Verifies:`);
> - a bare pointer to an ADR, grilling question or issue, where the code enforces a decision a reader would otherwise undo.
>
> Anything else (narration, restating the code, history, commented-out code, TODO/FIXME/XXX/HACK, justification for our own surprises) is a reason to rename, extract or retype instead. Lint suppressions need a rule that is faulty or style-only. CI catches the mechanical cases (ruff `ERA001`, `FIX001`–`FIX004`, `PGH004`; `site/` comment check). Review catches the rest.

No glossary change. The comment-sicko's `/how` and `/why` skills are not installed here, so its sweep skips that step.
