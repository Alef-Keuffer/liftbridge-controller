# Observe Simulation playback in Chrome

- **Who:** Alef Keuffer, shared tooling (no bridge role)
- **Tools:** T3 Code, Codex GPT-6.3 Astra, mattpocock-skills:implement, mattpocock-skills:tdd, mattpocock-skills:code-review, mattpocock-skills:pr
- **Goal:** Make the browser tests deterministic for #347.
- **Context given:** AGENTS.md, GLOSSARY.md, SPEC.md, TEST.md §3.2, #347 and the #337 session record.
- **Prompt (summary):** Reproduce the intermittent browser failure, fix it, review the change and open a PR through finishsession.
- **Outcome:** Corrected [browser tests](../pages/browser.test.js) for S5, D8, T5 and T14. Chrome observes the raise and pauses at step 36. Inspect starts playback on Enter, and virtual time tests that playback stays paused. A Chrome exit fails later commands promptly. The S1 initialization fix and delayed TEST.md regression arrived from main in #351. No airlock copies. The original #337 case is unknown. All 20 consecutive full runs passed with 30 tests each, including live mode. The shared check and six commentdiff tests passed.
- **Where it was wrong:** The first keyboard change could send Enter before Chrome installed the listener. Freezing virtual time before Enter could also stall source loading.
- **Caught by:** Two full runs and two of 16 focused runs missed the listener. Stalling Node for 4.2 seconds exposed the keyboard race and the virtual time problem.
- **Harness fix:** Await listener registration before sending Enter. Check the playing label and the exact source line. Reject observer errors so a missing span fails promptly. All 20 focused keyboard runs and the four cases under the 4.2-second stall passed.
