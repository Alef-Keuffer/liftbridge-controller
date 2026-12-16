# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the "Label in our tracker" column to match whatever vocabulary you actually use.

## Follow-up ticket bar

Until 2026-12-18, the bar covers only follow-ups that would change `SPEC.md`, `TEST.md`, `scenarios/`, `model/` or `safetycheck/`. Open or accept one of those only when it fixes:
- a broken safety or liveness property,
- a failing test, or
- an ambiguity that actually blocks an implementation.

Close cosmetic doc drift or speculative corner-case tickets on those files as `wontfix`. Site, tooling, refactor and other docs tickets go through normal triage.

The bar and the spec freeze end on 2026-12-18, after the presentation on 2026-12-17. From then on, a change to any file goes through normal triage and review. ADR-0012's design rules stay: TLC before a state-machine change, no timer for causality, and `safetycheck/` safety-only ([ADR-0012, amendment of 2026-12-16](../adr/0012-tla-model-and-safety-only-checker.md)).
