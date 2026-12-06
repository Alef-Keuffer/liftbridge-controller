# SPEC.md reply-queue sentence cites the driver-drain rule

- **Who:** Alef Keuffer, oracles
- **Tools:** Claude Code (Claude Opus 5.5)
- **Goal:** the last nit from the final check of stack 114, on PR #110 (#88)
- **Context given:** SPEC.md section 3.4 and TEST.md section 3.1 (Replies and draining), and the final reviewer's analysis
- **Prompt (summary):** fix the SPEC.md section 3.4 sentence that said the hardware "never blocks indefinitely" on a full reply queue
- **Outcome:** accepted. The sentence had said the hardware never blocks indefinitely, while its send retries until the run stops. It now says the send retries until the reply is sent or the run stops, and that it cannot deadlock because the test driver drains every reply before it sends (TEST.md, section 3.1). Wording only; no transition, property or queue count changed (C2, D1).
