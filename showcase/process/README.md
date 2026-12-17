# Process

The offline report ([Review the report offline](../build/README.md)) runs
build.py on its copy of this folder to fill the timeline. Run
`python3 -m unittest discover showcase/process` for its tests.

Process (showcase/process/index.html) shows the weekly timeline that
build.py renders from showcase/process/claims.json at the selected
process revision. Each record gives an id, a date, a claim, the students who did
the work, a lane (Shared, Ada/SPARK, Java or Rust), optional `ids` of SPEC.md, TEST.md and ADRs, and one
or more evidence excerpts. The build stops on an absent field, an id that is
not of the form `<section>/<slug>` or that another claim already has, an invalid
date, an unknown student or lane, an id missing from SPEC.md, TEST.md or
docs/adr, an excerpt that is not on exactly one line, or a date that its
evidence contradicts: a dated agent-log entry or grilling record, a row of
AGENT_LOG.md, or a date inside the excerpt. A number in a claim needs a
`count` of agent-log entries on one day, which must match the revision.
Write claims without other numbers or dates. A revision without
showcase/process/claims.json shows no timeline.

The Team and Practices sections are static text in index.html, drafted
from the repository's evidence: every paragraph, list item and table row
links to a file in the repository, and test_sections.py checks that each
link exists.

## Claim ids

Every Process claim has an `id` of the form `<section>/<slug>`, as
`people/alef-ada-ownership`: lower-case words joined by hyphens on each
side of the slash. The section is the Process section that holds the
claim (`timeline` for the claims in this folder); each section keeps its
claims in its own `claims.json`, and a test checks that each id names the
folder of its file. An id is unique across every section,
never renumbered or reused, and kept when the claim's wording changes.
Metrics, reviews and their resolution cite claims by id
([parallel tickets](../../docs/grilling/2026-12-16-parallel-tickets.md),
Q8). The review record format is in [reviews/README.md](reviews/README.md).
