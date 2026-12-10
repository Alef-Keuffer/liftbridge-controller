# Proof steps for Format_Bridge_Ms's loop invariant, and a GNATprove cache saved on failure (#200, PR #208)

- **Who:** Alef Keuffer (`Alef-Keuffer`), test driver
- **Tools:** Claude Code (Claude Opus 5.5); no skill
- **Goal:** make `ada-prove` pass on PR `#208` (`#200`), and make the job faster
- **Context given:** PR `#208`, the failed `ada-prove` log, issue `#200`, `AGENTS.md`
- **Prompt (summary):** Why did `ada-prove` fail on `#208`? Are `pragma Assert`s cheating? Then: add the fixes that are not cheating, so that CI passes and `ada-prove` gets faster.
- **Outcome:** Accepted. Nothing copied from the airlock.
  - The cause: on CI, GNATprove left the second loop invariant of `Format_Bridge_Ms` (`log_writer.adb`) unproved (`medium`). Locally Z3 proved it in 5975 steps, close to the level-2 limit, so the slower CI runner timed out. The step needs non-linear arithmetic (`Rem_V * Pow10`) and one unfolding of the recursive ghost `Parse_Natural` on an updated `Buf`.
  - The fix: a `declare` block in the loop with two ghost constants (`Old_Buf`, `Old_Rem`) and seven `pragma Assert`s, each proved by GNATprove: the `div`/`mod` identity, the unchanged tail, its unchanged `Parse_Natural`, the new digit's value, one unfolding of `Parse_Natural`, `Pow10 (k + 1) = 10 * Pow10 (k)`, and the product. The invariant now proves in 1 Z3 step. Zero `pragma Assume`, zero `pragma Annotate`, level 2. `Implements: D9` unchanged.
  - Speed: proof results show that the 14-minute run proved most of the crate cold, because `messages.ads` changed. `actions/cache` saves only on success, so the failed run saved nothing for its rerun. `.github/workflows/ada.yml` now restores with `actions/cache/restore@v4` and saves with `actions/cache/save@v4` under `if: always()`, but only when the prove step ran and the key was not hit exactly.
  - Merged `origin/main` into the branch first (no conflicts).
  - `alr -n test` passes: 33 unit tests, every scenario in `scenariocheck`, and all 2800 checks proved.
- **Where it was wrong:** Nothing found.
- **Caught by:** —
- **Harness fix:** None.
