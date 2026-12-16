# Claim ids and the review record format

- **Who:** Alef Keuffer, test driver
- **Tools:** Claude Code, Claude Opus 5.5; skills `implement` and `code-review` (user skills in `~/.claude/skills/`, no plugin namespace)
- **Goal:** #368, P5 of the parallel tickets record: one stable id per Process claim and the review record format
- **Context given:** issue #368; Q8 and Q17 of `docs/grilling/2026-12-16-parallel-tickets.md`; Q39–Q42 of `docs/grilling/2026-12-16-grader-experience.md`; issues #314–#318
- **Prompt (summary):** `/implement #368 as test driver`.
- **Outcome:** accepted. `showcase/process/timeline.json` became `showcase/process/claims.json`, and each of its 20 claims has an id `timeline/<slug>`. `build.py` requires the id, checks the form `<section>/<slug>` and rejects a duplicate (`check_ids`); it reads only `claims.json`, so a revision without it shows no timeline. New tests in `showcase/process/test_build.py` cover an absent id, ill-formed ids and two claims with one id, and check every `claims.json` under `showcase/process/` together, so ids are unique across sections. The offline report's Process page is byte-identical to main's apart from the revision. `showcase/process/README.md` describes claim ids; the new `showcase/process/reviews/README.md` gives the record format of `{ada,java,rust,shared}.md`, findings listed by claim id. No spec ids served; nothing copied from the airlock. SPEC.md, TEST.md, scenarios/ and model/ are unchanged.
