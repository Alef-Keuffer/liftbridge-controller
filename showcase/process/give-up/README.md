# The give-up decision

`index.html` follows the give-up decision across the team (#313; grader
experience, Q5, Q29, Q33, Q39, Q45), with two kinds of evidence labelled
apart (ADR-0016):

- **From an unclear phrase to a rule.** The superseded give-up wording, from
  issue #8's "a boat loses its turn" through boat give-up, Q9, the wording fix
  of 2 December and ADR-0011, cited at the process revision and drawn apart
  from the specification.
- **The rule today.** E1, P6, P13, D16 and AS11 from the captured SPEC.md, why
  `SignalRed` matters, and the lines of `model/LiftBridge.tla` that model the
  boat's pass, T19, T20 with T24 and P13's invariant.
- **Reviews that shaped the two outcomes.** The Rust, Java and Ada/SPARK
  agent-log entries where review found or added T19, T20 or T24, each linked
  to the outcome that now takes that transition.
- **The two outcomes in the captured runs.** For S3's outcome 2 (T20) and
  outcome 3 (T19), the first captured run that took it, with its event opening
  Simulation at that step, and how many runs ended that way.

Each `<a data-process|data-capture data-excerpt>` becomes an excerpt in the
offline build (showcase/build/offline.py); `data-revision` names the reviewed
main revision whose passages were checked. Check the excerpts again before
changing it. Run the offline browser check with
`node --test showcase/process/give-up/browser.test.js`.
