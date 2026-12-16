# Retrospectives

Retrospectives (`showcase/process/retrospectives/index.html`) shows
[RETROSPECTIVE.md](../../../RETROSPECTIVE.md) at the process revision, whole
and word for word: the team's shared retrospective, then each student's own
account, each an article under its own heading and author, with a navigation
link to each (grader experience, Q13, Q35, Q42). The anchors are GitHub's, so
the retrospective's own links between its sections work on the page, and a
direct link such as `#diogo-ferreira` opens one account. Links to repository
files open on GitHub at the process revision.

The offline build runs `build.py FOLDER SHA DATE` on its copy of this folder
(#409). It reads RETROSPECTIVE.md and AGENT_LOG.md (for the students' names)
at the process revision and passes them to `render.py`, which renders the
accounts with Python's standard library: the Markdown RETROSPECTIVE.md uses
(headings, one-line paragraphs and list items, bold, code and links). It is
not `marked`, because the CI container that runs the Python suites has no
`node`. The committed page holds no copy of the text, so nothing needs
regenerating when RETROSPECTIVE.md changes.

Above the accounts, "What remained difficult" is an editorial summary written
for this site, not part of the retrospective (Q36). Under review effort,
different workflows, token limits, test duration and ambiguous requirements,
it lists effects, responses and what is still open, or "None recorded" where
the retrospective gives none, each attributed. Each point is written in the
page as `<dd><a data-quote="text">claim</a></dd>`, and `render.py` turns it
into an evidence control: the one line of RETROSPECTIVE.md at the same
revision that holds the text, the line on GitHub, and the account that holds
it on the page (Q45). A point whose text is on no line or on several at that
revision is left out, and an in-page link whose heading is absent is kept;
the build names each on stderr as `Review …` and does not fail, so an older
process revision still builds (ADR-0016).

## Checks

```sh
python3 -m unittest discover showcase/process/retrospectives
node --test showcase/process/retrospectives/browser.test.js
```

`test_render.py` checks that the accounts' text equals the source with the
Markdown syntax removed, their headings and authors, lists, emphasis, code
and links at the revision,
a summary point's evidence, and the points and links left for review. It
also fills the committed page from the current RETROSPECTIVE.md and fails on
any `Review` line, so a change that rewords a quoted line fails in its own
pull request, naming the `data-quote` to update; only an older process
revision builds with points left out.
`browser.test.js` builds the offline report and checks, with every external
request blocked, that the four accounts and the 23 evidence excerpts are
there, that Tab and Enter reach an account from the navigation with visible
focus, and that a direct link to each account opens at it.
