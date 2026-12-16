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
with the vendored `marked`. It is not yet a `build.py` rendering at the
process revision, because a rebuild at another revision may not yet change
this page (#421). Until then, run it from the repository root after any
change to RETROSPECTIVE.md:

```sh
node showcase/process/retrospectives/render.js
```

Above the accounts, "What remained difficult" is an editorial summary written
for this site, not part of the retrospective (Q36). Under review effort,
different workflows, token limits, test duration and ambiguous requirements,
it lists effects, responses and what is still open, or "None recorded" where
the retrospective gives none, each attributed. Each point is written in the
page as `<a data-quote="text">claim</a>`, and `render.js` turns it into an
evidence control: the one line of RETROSPECTIVE.md holding the text, its line
on GitHub and the account that holds it on the page (grader experience, Q45).
It does not use the offline build's `data-process` excerpts, which are pinned
to the selected process revision (ADR-0016): the summary must quote the same
copy as the accounts it summarises, and a revision older than an account
would not hold its lines.

## Checks

```sh
node --test showcase/process/retrospectives/render.test.js
node --test showcase/process/retrospectives/browser.test.js
```

`render.test.js` fails when the page is stale against RETROSPECTIVE.md, when
its text differs from the source with the Markdown syntax removed, or when a
summary point's text is on no line or on several.
`browser.test.js` builds the offline report and checks, with every external
request blocked, that the four accounts and the 23 evidence excerpts are
there, that Tab and Enter reach an account from the navigation with visible
focus, and that a direct link to each account opens at it.
