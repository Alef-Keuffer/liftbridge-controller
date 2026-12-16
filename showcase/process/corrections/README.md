# Agent corrections

`index.html` shows, for each student, two documented cases where agent work
was wrong, and PR #41's rejection apart as a tooling decision (#312; grader
experience, Q5, Q12, Q32, Q32a, Q39, Q42). Each example gives what the agent
proposed, the defect, who or what found it and how, the resolution, and its
evidence: lines of dated records, cited as `<a data-process data-excerpt>`
links that showcase/build/offline.py turns into excerpts at the process
revision, and the pull request reviews and commits on GitHub.

The examples live in `claims.json` (ids `corrections/<slug>`,
showcase/process/README.md). Beside the timeline's fields, each has `kind`
(`correction` or `rejection`), `proposal`, `defect`, `detection`,
`detected_by`, `resolution`, `links` (label and GitHub URL) and an optional
`note` that corrects the record it cites. After changing them, regenerate the
page at the main commit the citations were checked at:

```sh
python3 showcase/process/corrections/corrections.py <main commit>
```

It stops on any problem that showcase/process/build.py's check finds, an
absent field, an unknown kind or a link off the repository's GitHub.
`python3 -m unittest discover showcase/process/corrections` checks the records
and that `index.html` is the page they render; `node --test
showcase/process/corrections/browser.test.js` opens it offline. `./check` and
CI find both by their names (`tools/tests/suites.py`).
