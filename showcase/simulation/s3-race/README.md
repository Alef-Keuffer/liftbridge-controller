# S3: when two events race

`index.html` explains S3's give-up race for the report (#304; grader experience,
Q24, Q25, Q33). Everything it counts comes from the capture, read in the
browser from the offline build's `site/runs/`:

- **Four legal orders, three outcomes.** Each alternative of the captured
  expected log (`site/runs/src/scenarios/s3_give_up_race.expected.txt`), from
  the green labelled `t1` to the river's first `Release`, beside how many runs
  matched it; an alternative no run matched is marked unobserved. Below it,
  E1, T11, T18, T19, T20 and P13 are explained with the boat signal's
  confirmation and the channel events, each id linking to Traceability.
- **What the captured runs matched.** The runs per language and alternative,
  from each run's `tracecheck.matched` in the Ada, Java and Rust captures.
- **Two recorded outcomes side by side.** The first run that matched
  alternative 2 beside the first that took T19 (alternative 3 or 4), each line
  opening Simulation at that step.
- **Why counting runs proves no coverage.** Why T19 and T35 are covered by TLC
  and unit tests, not by S3's frequencies, with TEST.md permalinks pinned to the
  capture.

`s3-race-core.js` holds the pure logic. Run its tests with
`node --test showcase/simulation/s3-race/s3-race-core.test.js`, and the page's
browser check with `node --test showcase/simulation/s3-race/browser.test.js`.
`./check` and `ci.yml` run neither yet: their lists name `showcase/*/` only.
