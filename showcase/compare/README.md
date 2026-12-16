# Compare

Run `python3 -m http.server 8295 --bind 127.0.0.1` from the repository root
and open [Compare](http://127.0.0.1:8295/compare/?run=s3_give_up_race&log=run8).
Stop with Ctrl+C. The page stays outside the Pages artifact until release.

Compare shows one scenario's captured Ada/SPARK, Java and Rust logs side by
side. Each row holds the lines that matched one expected line, as
`tracecheck` aligned them at capture (site/compare-core.js); a shaded row
falls in a `...` gap, and lines that matched no alternative follow unaligned.
Each language has its own run picker where a scenario was run several times
(S3). The address keeps the choices: `run=` the scenario, `log=` a run for
every language (the classic page's bookmark) and `ada=`, `java=` or `rust=`
one language's run. A marked row outside a gap differs between the runs; "Only rows that
differ" hides the rest. Each header gives the run's file, verdicts and, for
an `or` expected log, the alternative it matched.

An expected line number opens that line in the source inspector
(overview/inspector.js), and an id chip opens its locations; tabs follow
`#src=…&tab=…`. A log line opens its step in Simulation and records
`#at=<language>.<step>`, so Back returns focus to that line. ↑ and ↓ move
between rows in the focused column.

Run `node --test --test-name-pattern=Compare showcase/compare/browser.test.js` for the
browser checks; one reads S1 and S3 from the offline build at phone and
desktop sizes in both themes.
