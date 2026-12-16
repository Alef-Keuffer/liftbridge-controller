# Review records

Each independent review of the Process claims leaves one record here
([grader experience](../../../docs/grilling/2026-12-16-grader-experience.md),
Q40–Q42; [parallel tickets](../../../docs/grilling/2026-12-16-parallel-tickets.md),
Q8). The records are Markdown files for people and for the resolution
ticket, not pages: no Process page renders them.

| Record | Scope | Ticket |
| --- | --- | --- |
| `ada.md` | Ada/SPARK claims | #314 |
| `java.md` | Java claims | #315 |
| `rust.md` | Rust claims | #316 |
| `shared.md` | Shared chronology, specification evolution, practices, assignment alignment and counts | #317 |

## Record format

A record starts with a heading naming its scope, then these lines:

- **Revision:** the full commit sha and its date, at which the claims and
  their sources were read.
- **Context:** that the review ran in a fresh context dedicated to this
  scope, and the agent session's log entry.

Then one `## <claim id>` section per claim reviewed, in the order of the
claims files, each with:

- **Verdict:** `supported`, `partly supported`, `contradicted` or
  `unverifiable`.
- **Sources:** each passage compared, as `path:line` at the revision
  followed by the exact quoted text. Mark a first-person account as
  `testimony`; anything else is an established fact.
- **Finding:** what differs between the claim and its sources, including
  missing evidence or conflicting accounts. `None` for a supported claim.
- **Resolution:** left empty by the review. The resolution ticket (#318)
  fills it: published, narrowed, corrected or removed, with the commit,
  and the outcome of the re-review of a substantively changed claim.

A finding cites a claim only by its id (`timeline/rust-skeleton-rebuilt`),
never by its position or wording, so that it still points to the claim
after the wording changes. A claim reviewed by no record has no section.
