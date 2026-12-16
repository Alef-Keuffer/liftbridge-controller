# Retrospectives

Retrospectives (`showcase/process/retrospectives/index.html`) shows
[RETROSPECTIVE.md](../../../RETROSPECTIVE.md) whole and word for word: the
team's shared retrospective, then each student's own account, each an article
under its own heading and author, with a navigation link to each
(grader experience, Q35, Q42). The anchors are GitHub's, so the
retrospective's own links between its sections work on the page, and a direct
link such as `#diogo-ferreira` opens one account. Links to repository files
open on GitHub at `main`.

`render.js` writes the accounts into the page's `<section id="accounts">`
with the vendored `marked`. It is not a `build.py`, because the offline build
runs only a section's own `build.py` (`showcase/process/build.py`), not a
page's. Run it from the repository root after any change to RETROSPECTIVE.md:

```sh
node showcase/process/retrospectives/render.js
```

Above the accounts, "What remained difficult" is an editorial summary written
for this site, not part of the retrospective (Q36). Under review effort,
different workflows, token limits, test duration and ambiguous requirements,
it lists effects, responses and what is still open, or "None recorded" where
the retrospective gives none, each attributed and citing
the one line of RETROSPECTIVE.md it rests on through `data-process` and
`data-excerpt`, which the offline build turns into evidence controls at the
selected process revision (ADR-0016).

## Checks

```sh
node --test showcase/process/retrospectives/render.test.js
node --test showcase/process/retrospectives/browser.test.js
```

`render.test.js` fails when the page is stale against RETROSPECTIVE.md or
when its text differs from the source with the Markdown syntax removed.
`browser.test.js` builds the offline report and checks, with every external
request blocked, that the four accounts and the 23 evidence excerpts are
there, that Tab and Enter reach an account from the navigation with visible
focus, and that a direct link to each account opens at it.
