# Metrics

The page (#309) counts the process at the process revision that
`showcase/build/offline.py` is given: the dated entries in `agent-log/` per
day, the ADRs and grilling records, the pull requests merged by a merge
commit in that revision's history, and the Process claims and cited
passages per section. A session may write several entries, so the page
counts entries, not sessions. Other GitHub figures need the network and
change after the fact, so the page leaves them out (grader experience, Q34).

`build.py` writes the page and `metrics.json`, the same numbers as data,
both labelled with the revision and its date. Two builds of one revision
are identical, and any change to the revision's files is counted at the
next build.

## Numbers in the students' words

`quoted.json` lists numbers written in the reflections, each as `who`,
`path` and `excerpt`. The page shows the one line that holds each excerpt,
as written, and never recomputes it. An excerpt on no line or on several,
or a `who` outside the team, stops the build.

## Changed evidence

`reviewed.json` records, for each claim id, the cited lines its last
independent review compared (grader experience, Q40–Q43). When a cited
line changes, or its excerpt no longer names one line, the claim needs
another review: the build prints it on stderr and lists it on the page,
and `test_metrics.py` fails in CI until it is reviewed again. An edit
elsewhere in a cited file changes nothing. A record whose claim is gone
also fails the test. A claim with no record has no review yet, as every
claim before the reviews of #314–#317. An evidence line moved to another
file also needs another review. After a review, or a renewed one,
record the claims it compared from the repository root:

```sh
python3 showcase/process/metrics/build.py --record timeline/rust-skeleton-rebuilt people/oracles-shared-and-reviewed
```

Run `python3 -m unittest discover showcase/process/metrics` and
`node --test showcase/process/metrics/browser.test.js`.
