# Shared work and each owner’s workflow

The page (#310) follows the common path once, as four tabs: one
specification, expected logs from oracle sessions, three implementations
and the shared checks. It then sets ADR-0007's plan, a rotation of roles by
phase, beside what happened: no student changed implementation, and roles
changed between agent sessions. Each owner, Alef Keuffer (Ada/SPARK), Diogo
Ferreira (Java) and Luís Arruda (Rust), gets the same six sections, side by
side on a wide screen, with links to their reflection and their corrections
in the agent log. The last section gives the group's choice of Ada/SPARK if
one implementation is required.

Every statement is a claim in `claims.json`, in the format of
[the Process README](../README.md) plus a `place`: the `data-place` of the
list in `index.html` that shows it. `showcase/build/offline.py` runs
`build.py` on the copied page with the process revision. It reads the
claims at that revision, checks them with the timeline's own check
(`../build.py`), and fills each list with its claims and their evidence. A
claim with a problem, a claim whose place has no list, or a list with no
claim stops the build. A revision without `claims.json` leaves the lists
empty and says so.

`people.js` turns the four stages into tabs (click, arrow keys, Home and
End); without it every stage shows. Run
`python3 -m unittest discover showcase/process/people` and
`node --test showcase/process/people/browser.test.js`.
