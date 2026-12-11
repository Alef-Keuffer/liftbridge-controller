# Proof steps for Format_Bridge_Ms's loop invariant, and a GNATprove cache saved on failure (#200, PR #208)

- **Who:** Alef Keuffer (`Alef-Keuffer`), test driver
- **Tools:** Claude Code (Claude Opus 5.5); no skill
- **Goal:** make `ada-prove` pass on PR `#208` (`#200`), and make the job faster
- **Context given:** PR `#208`, the failed `ada-prove` log, issue `#200`, `AGENTS.md`
- **Prompt (summary):** Why did `ada-prove` fail on `#208`? Are `pragma Assert`s cheating? Then: add the fixes that are not cheating, so that CI passes and `ada-prove` gets faster. Then: CI failed again; continue.
- **Outcome:** Accepted. Nothing copied from the airlock.
  - The cause: on CI, GNATprove left the second loop invariant of `Format_Bridge_Ms` (`log_writer.adb`) unproved (`medium`). Locally Z3 proved it in 5975 steps, close to the level-2 limit, so the slower CI runner timed out. The step needs non-linear arithmetic (`Rem_V * Pow10`) and one unfolding of the recursive ghost `Parse_Natural` on an updated `Buf`.
  - The fix: a `declare` block in the loop with two ghost constants (`Old_Buf`, `Old_Rem`) and seven `pragma Assert`s, each proved by GNATprove: the `div`/`mod` identity, the unchanged tail, its unchanged `Parse_Natural`, the new digit's value, one unfolding of `Parse_Natural`, `Pow10 (k + 1) = 10 * Pow10 (k)`, and the product. The invariant now proves in 1 Z3 step. Zero `pragma Assume`, zero `pragma Annotate`, level 2. `Implements: D9` unchanged.
  - Speed: proof results show that the 14-minute run proved most of the crate cold, because `messages.ads` changed. `actions/cache` saves only on success, so the failed run saved nothing for its rerun. `.github/workflows/ada.yml` now restores with `actions/cache/restore@v4` and saves with `actions/cache/save@v4` under `if: always()`, but only when the prove step ran and the key was not hit exactly.
  - Merged `origin/main` into the branch first (no conflicts).
  - The next CI run failed on another check near the limit: `Format_Line`'s contract case (`medium: contract case might fail`, provers reached the time limit). Locally only Z3 proved it (2902 and 7996 steps); CVC5 and Alt-Ergo timed out. A new expression function `Line_Of (Msg, Bridge_Ms)` (message, `" # "`, `Format_Bridge_Ms`, `" ms"`), used by both the `Contract_Cases` and the body, makes each case a match of two identical calls: CVC5 and Z3 both prove each in 0.2 s or less. Transparent, so the contract says the same. `Implements: D9`.
  - The same run confirmed that the cache save on failure works (`Cache saved with key: gnatprove-…`).
  - Two more proved asserts in `Format_Bridge_Ms` (all digits in `Buf (Pos .. 11)`, then the bare `Parse_Natural` unfolding) bring its slowest assert from 0.53 s to 0.01 s. A scan of the per-VC proof attempts in `obj/gnatprove/*.spark` now puts every `log_writer` VC at 0.22 s or less for its fastest prover, against level 2's 5 s timeout.
  - `alr -n test` passes: 33 unit tests, every scenario in `scenariocheck`, and all 2805 checks proved.
- **Where it was wrong:** It reported the first push as fixing CI after checking only the one VC that had failed. The next CI run failed on another VC that was close to the limit.
- **Caught by:** CI on PR `#208`, reported by the student; then a scan of every VC's proof attempts.
- **Harness fix:** None.
