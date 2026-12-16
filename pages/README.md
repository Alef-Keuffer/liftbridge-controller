# Review the report offline

From a full checkout with Python 3 and Git, choose a reviewed main commit
for the process evidence. Check the cited retrospective excerpts when
changing this revision (ADR-0016). From the repository root run

```sh
out=$(mktemp -d)
python3 pages/offline.py "$out" --process origin/main
python3 -m http.server 8293 --bind 127.0.0.1 --directory "$out"
```

Open [Overview](http://127.0.0.1:8293/) with Wi-Fi off in a fresh browser
profile. Follow Replay S1, then open the
[captured Ada and SPEC tabs](http://127.0.0.1:8293/site/player.html?run=s1_main#step=5&src=SPEC.md:61:r;ada/src/system/road_controller.adb:92:c&tab=1).
Check the highlighted Ada, select SPEC.md for its diagrams and go to the
last event of S1. Open [Simulation](http://127.0.0.1:8293/simulation/)
to inspect S5, then pick another scenario, language or run, and
[Compare](http://127.0.0.1:8293/compare/?run=s3_give_up_race&log=run8) for the three languages side by side, and
[Model checking](http://127.0.0.1:8293/verification/model.html?demo=BrokenBarriers)
to step through the mutant's counterexample. GitHub and the public Classic link require internet.
Stop the server with Ctrl+C. The directory can travel to another machine
with an HTTP server. Live execution still uses the separate site/serve.py.

The generator reads the working tree, stamps local assets with HEAD and
labels process links with the selected commit and its date (default HEAD).
Each Overview claim with a `data-excerpt` becomes an evidence control: the
one line that holds the excerpt, its line permalink on GitHub, and the date
and commit of its source. Execution excerpts come from the capture in
site/runs, process excerpts from the selected commit. A excerpt missing at
its revision, or found on more than one line, stops the build. A process
excerpt whose line differs from the revision pinned in Overview is named
for review on stderr. A documentation-only rebuild changes only the process
evidence in overview/index.html. Use a new empty directory
for each build. Pages continues to build only committed site/ and the
classic-baseline tag in a separate directory.

## Process timeline

Process (process/index.html) shows the weekly timeline that
pages/timeline.py renders from process/timeline.json at the selected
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

## Checks

```sh
python3 -m unittest discover pages
node --test 'site/*.test.js' traceability/trace-core.test.js
node --test pages/browser.test.js '*/browser.test.js'
```

The Python tests compare two builds byte for byte and inspect the complete
Pages artifact against both Git trees. The offline Chrome test allows only
the local server origin and fails on attempted external requests. Set
CHROME to the executable if needed. The separate live check needs BRIDGE
or ada/bin/bridge_main.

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
