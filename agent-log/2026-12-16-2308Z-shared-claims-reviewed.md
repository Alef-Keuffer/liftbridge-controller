# Shared Process claims reviewed against their sources

- **Who:** Alef Keuffer, test driver
- **Tools:** T3 Code with Claude Code (Opus 5.5); skills `user:implement`, `user:code-review`, `user:pr`
- **Goal:** #317, Showcase 27/34: an independent review of the shared Process claims (chronology and overlap, specification evolution, the give-up case study, PR #41's attribution, practices, assignment alignment and counts)
- **Context given:** issue #317; AGENTS.md; `showcase/process/README.md` and `showcase/process/reviews/README.md`; the three claims files and the give-up page; the dated records they cite; grader experience Q37 and Q39–Q43; ADR-0015, ADR-0016; git history; GitHub pull requests, reviews and issues. No other review record existed, and none was read.
- **Prompt (summary):** `/implement #317 as test driver, then /pr`.
- **Outcome:** accepted. `showcase/process/reviews/shared.md` reviews 35 shared claims and 6 give-up passages at `3893561`: 25 claims supported, 10 partly supported, none contradicted or unverifiable; 5 passages supported, 1 partly supported. Four observations belong to no single claim: an earlier AGENTS.md, Rust started before the languages were chosen, rotation as the brief asks, and oracle pull requests merged without another member's review. Findings handed to #318. `metrics/reviewed.json` is left unchanged, because the four parallel reviews share it. Nothing was copied from the airlock.
- **Where it was wrong:** the first draft of the counts said the retrospective's "about 1.5 minutes" was the Ada job. Rereading the Rust entry showed that it is derived from the 484 s to 63 s scenario-run figure.
- **Caught by:** a reread of the cited entry.
