# Reconfirmed the repeated openings for a boat that stays at the approach

- **Who:** Alef, oracles
- **Tools:** T3 Code (Claude Code, Claude Opus 5.5); skills `mattpocock-skills:grill-with-docs`, `mattpocock-skills:grilling` and `mattpocock-skills:domain-modeling`
- **Goal:** Confirm or replace [stalled boat and tailgating, Q1](../docs/grilling/2026-12-05-stalled-boat-and-tailgating.md) before the spec freeze (`#88`)
- **Context given:** the stalled-boat grilling record, `SPEC.md` (`A2`, `E1`, `P4`, `P8`, `P9`, `D18`), `TEST.md` section 3.1 and `S8`, the `#88` checklist and its comment, PR #94 (`model/LiftBridge.tla`)
- **Prompt (summary):** Reopen Q1 only to confirm or replace it: a boat that stays at the approach gets an opening every `ROAD_MIN_OPEN`, the bridge never rests, and a boat behind it is not served, with no alarm. Do not edit `SPEC.md`, `TEST.md` or the model; a replacement needs a new grilling doc, a TLC run and a corrected `#88` comment.
- **Outcome:** Accepted; Q1 kept. Boats pass in the order they arrive (TEST.md, section 3.1), so the boat behind is blocked by the queue and no controller rule serves it. A retry limit or a river fault would only give the road back to cars, which `P9` already bounds, at the cost of new `M2` state, an arbitrary count, a new `UNLESS` in `P8` and a model change. No new grilling doc. The `#88` checklist line and comment 7441922561, item 1, now add "since boats pass in the order they arrive (TEST.md, section 3.1)". `M2`, `P8`, `S8` and the model are unchanged.
