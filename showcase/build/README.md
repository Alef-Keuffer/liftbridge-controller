# Review the report offline

From a full checkout with Python 3 and Git, choose a reviewed main commit
for the process evidence. Check the cited retrospective excerpts when
changing this revision (ADR-0016). From the repository root run

```sh
out=$(mktemp -d)
python3 showcase/build/offline.py "$out" --process origin/main
python3 -m http.server 8293 --bind 127.0.0.1 --directory "$out"
```

Open [Overview](http://127.0.0.1:8293/) with Wi-Fi off in a fresh browser
profile and follow its links. Each section's README says what its page
shows. GitHub and the public Classic link require internet.
Stop the server with Ctrl+C. The directory can travel to another machine
with an HTTP server. Live execution still uses the separate site/serve.py.

The generator reads the working tree, stamps local assets with HEAD and
labels process links with the selected commit and its date (default HEAD).
Each Overview claim with a `data-excerpt` becomes an evidence control: the
one line that holds the excerpt, rendered, its line permalink on GitHub, then
a "Read in context" link, and the date and commit of its source. Read in
context opens the passage on this site: RETROSPECTIVE.md on Retrospectives at
the heading above the line, a captured file in the inspector's rendered view
of Specification at the line (site polish, Q2a). Execution excerpts come from the capture in
site/runs, process excerpts from the selected commit. A excerpt missing at
its revision, or found on more than one line, stops the build. A process
excerpt whose line differs from the revision pinned in Overview is named
for review on stderr. A documentation-only rebuild changes only the process
evidence in overview/index.html. Use a new empty directory
for each build. Pages builds this report at the root and the
classic-baseline tag at classic/ ([Switch the default site](../deployment/README.md)).

## Sections

A section is a folder of `showcase/` holding a page, at any depth, that
loads `overview/report.js`. The generator finds each section, copies its
pages, scripts and styles with their sub-folders to the folder of the
same name at the root of its output, so `showcase/overview` is served at
`/overview/`, and then runs the
section's own `build.py FOLDER SHA DATE` on the copy when it has one,
with the selected process commit and its date. A nested page's own
`build.py` runs the same way on its copied folder, after its parents'.
A new page needs no change here or in the tests.

## Checks

From the repository root, `./check` runs the linters and every test suite
that `tools/tests/suites.py` finds by file name, at any depth. CI runs the
same suites by kind:

```sh
./check
python3 tools/tests/suites.py --run python
python3 tools/tests/suites.py --run node
python3 tools/tests/suites.py --run browser
```

`python3 tools/tests/suites.py` prints each suite with its command.

The Python tests compare two builds byte for byte and inspect the complete
Pages artifact against both Git trees. The offline Chrome test allows only
the local server origin and fails on attempted external requests. Set
CHROME to the executable if needed. The separate live check needs BRIDGE
or ada/bin/bridge_main.

## Page lint

`lint/` checks every page of the offline build, the artifact Pages deploys,
served on a local port in headless Chrome (site polish, Q4, Q8). Each page
is loaded at each viewport in light and dark, four loads at once, each in a
Chrome of its own, and every rule checks it. In
the browser suite the viewports are 390×844, 1366×768 and 1920×1080; with
`LINT_VIEWPORTS=full` they are the eight sizes of grader experience Q47b:

```sh
node --test showcase/build/lint/browser.test.js
LINT_VIEWPORTS=full node --test showcase/build/lint/browser.test.js
```

`LINT_RULES` limits the lint to the rules it names, comma-separated, as
the rule files are named; an unknown name fails the run:

```sh
LINT_RULES=contrast node --test showcase/build/lint/browser.test.js
LINT_RULES=overflow,placeholder node --test showcase/build/lint/browser.test.js
```

The nightly workflow `lint-nightly.yml` runs the full set on `main`, or
when started by hand. A scheduled run is skipped when `main` has not
changed since the last one. A failure opens one `needs-triage` issue,
or comments on the one already open (site polish, Q12).

A rule is one file of `lint/rules/`, found by the lint without a list to
edit. It exports `check({ browser, page, events })`, which returns one
string per problem. `events` holds every Chrome DevTools Protocol event
since the page's navigation. Each rule file's first comment says what it
fails on. Its test is `lint/<rule>.browser.test.js`, which lints a fixture
page under `lint/fixtures/<rule>/` that has the defect and expects the rule
to fail on it.

## Local dependencies

The generator copies vendor/ unchanged. The JS and CSS files come from
[cdnjs](https://cdnjs.cloudflare.com/ajax/libs/), at these paths under libs/.
The adjacent licence files come from the corresponding npm release archives.

| Release | Files | Licence |
| --- | --- | --- |
| mermaid/11.6.0 | mermaid.min.js | [MIT](vendor/mermaid.LICENSE) |
| marked/15.0.12 | marked.min.js | [Marked](vendor/marked.LICENSE) |
| highlight.js/11.11.1 | highlight.min.js, languages/ada.min.js, styles/github.min.css, styles/github-dark.min.css | [BSD](vendor/highlight.js.LICENSE) |
| @fontsource/source-serif-4 5.2.5 (npm) | files/source-serif-4-latin-500-normal.woff2 | [OFL](vendor/source-serif-4.LICENSE) |

Body text and code use system fonts. The generated report uses Source Serif
4 for headings. No package installation or download runs during generation.
