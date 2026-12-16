# Process

The offline report ([Review the report offline](../build/README.md)) runs
build.py on its copy of this folder to fill the timeline. Run
`python3 -m unittest discover showcase/process` for its tests.

Process (showcase/process/index.html) shows the weekly timeline that
build.py renders from showcase/process/timeline.json at the selected
process revision. Each record gives a date, a claim, the students who did
the work, a lane (Shared, Ada/SPARK, Java or Rust), optional ids and one
or more evidence excerpts. The build stops on an absent field, an invalid
date, an unknown student or lane, an id missing from SPEC.md, TEST.md or
docs/adr, an excerpt that is not on exactly one line, or a date that its
evidence contradicts: a dated agent-log entry or grilling record, a row of
AGENT_LOG.md, or a date inside the excerpt. A number in a claim needs a
`count` of agent-log entries on one day, which must match the revision.
Write claims without other numbers or dates. A revision without
process/timeline.json shows no timeline.
