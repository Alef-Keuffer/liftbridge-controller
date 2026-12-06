# Linux x86_64 CI Setup for Alire 2, GNAT, GNATprove, SPARKlib, and AUnit

**Wayfinder ticket:** #118 (parent map #117, unblocks #122)  
**Date:** 2026-12-06  
**Scope:** Primary-source verification of running `ada/` under [ADR-0014](../adr/0014-ada-implementation-is-spark-throughout.md) on GitHub Actions Linux x86_64 runners (`ubuntu-latest`), complementing the macOS arm64 verification recorded in [the ADR-0014 grilling record](../grilling/2026-12-06-ada-spark-throughout.md).

---

## Executive Summary & Key Surprises

Every pinned tool and crate from ADR-0014 (`alr=2.1.1`, `gnat_native=16.1.0`, `gnatprove=16.2.0`, `sparklib=16.1.0`, `aunit=26.0.0`, plus `gprbuild=26.0.1`) exists in `alire-index` (`stable-1.4.0`), has verified Linux x86_64 artifacts/sources, and needs **no extra `apt` packages** on `ubuntu-latest`. However, primary-source inspection surfaced **six concrete gotchas** that directly shape `#122` and `.github/workflows/ci.yml`:

1. **GNATprove has `-j0`, NOT `--jobs=0`.** `configuration.adb` defines only the short switch `-j` (default `1`, single-core); there is no `--jobs` long flag.
2. **`alr gnatprove` fails if `alire.toml` declares >1 `project-files` entry.** `alr gnatprove` is a built-in alias for `alr exec -P1 -- gnatprove`, and `alr exec -P` aborts when `Project_Files.Length > 1`. `ada/alire.toml` must declare only `project-files = ["bridge.gpr"]` and invoke `tests/tests.gpr` explicitly via `alr -n exec -- gprbuild -P tests/tests.gpr`.
3. **`alr test` silences output on failure unless `-v` is passed (or `alire/alr_test_local.log` is printed).** `alr test` captures all `[[actions]]` stdout/stderr into `ada/alire/alr_test_local.log` and lowers its log level from `Info` to `Warning`.
4. **No `ALR_NO_INTERACTIVE` env var exists in Alire 2.1.1, and `alr test` does not propagate `-n` to child `alr` processes.** Every nested `alr` call in `[[actions]]` should pass `-n` explicitly (and CI should set `index.auto_update_asked = true` and disable the toolchain assistant).
5. **`gnatprove=16.2.0` bundles Z3 built against glibc 2.38/2.39**, so `ubuntu-22.04` (glibc 2.35) will fail; `ubuntu-latest` (now Ubuntu 26.04 with Python 3.14.4) and `ubuntu-24.04` (glibc 2.39, Python 3.12.3) both satisfy it.
6. **Two Linux-vs-macOS runtime/proof asymmetries:**
   - GNATprove's `--memlimit=1000` (implied by `--level=2`) is **ignored on macOS** (`setrlimit` limitation) but **enforced on Linux** — a proof using >1 GB RAM can pass locally on macOS arm64 and hit memlimit in Linux CI.
   - On unprivileged Linux (`runner` without `CAP_SYS_NICE`), `pragma Profile (Jorvik)` gracefully falls back from `Ceiling_Locking` / `SCHED_FIFO` to normal mutexes / `SCHED_OTHER` without crashing; static ceiling verification therefore rests on GNATprove (already required by ADR-0014).

---

## 1. Installation & Pinned Versions on Linux x86_64

### 1.1 Installing `alr` 2.1.1 on GitHub Actions `ubuntu-latest`

Two primary-source installation methods exist for `alr` 2.1.1:

#### Option A: Direct official release zip + SHA-256 verification (matches `.github/workflows/ci.yml`'s `tlc` job)

The official `alire-project/alire` release [`v2.1.1`](https://github.com/alire-project/alire/releases/tag/v2.1.1) (published `2026-05-29T06:06:40Z`) ships a prebuilt Linux x86_64 archive:

- **URL:** `https://github.com/alire-project/alire/releases/download/v2.1.1/alr-2.1.1-bin-x86_64-linux.zip`
- **Size:** 12,800,698 bytes
- **Digest (from GitHub release API):** `sha256:09c66bcd8c35dd4b97b72c3d9b76e44caa6964a2db35aba069f396f00f1f64c7`
- **Install steps** (per [`doc/getting-started.md` at `v2.1.1`](https://github.com/alire-project/alire/blob/v2.1.1/doc/getting-started.md)): extract `bin/alr`, prepend its `bin/` directory to `$GITHUB_PATH`, configure non-interactive settings, and select the pinned toolchain:
  ```bash
  alr -n settings --global --set index.auto_update_asked true
  alr -n toolchain --select gnat_native=16.1.0 gprbuild=26.0.1
  alr -n toolchain --disable-assistant
  ```
- **Pros:** Zero third-party GitHub Action dependencies (`actions/cache@v4` only, matching the existing `tlc` job in [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)), SHA-256 verified, full control over cache keys (including caching `gnatprove`, `sparklib`, and `aunit` alongside the toolchain in one pass).

#### Option B: Official `alire-project/setup-alire@v6.0.0`

The official action [`alire-project/setup-alire` release `v6.0.0`](https://github.com/alire-project/setup-alire/releases/tag/v6.0.0) (published `2026-06-02T20:20:18Z`) defaults to `version: '2.1.1'`. From [`action.yml`](https://github.com/alire-project/setup-alire/blob/v6.0.0/action.yml) and [`src/main.ts`](https://github.com/alire-project/setup-alire/blob/v6.0.0/src/main.ts):

- Downloads `alr-2.1.1-bin-x86_64-linux.zip` into `./alire_install` and adds `./alire_install/bin` to `PATH`.
- Runs `alr -n settings --global --set index.auto_update_asked true`.
- Runs `alr -n toolchain --select <inputs.toolchain>` followed by `alr -n toolchain --disable-assistant` (so pass `toolchain: 'gnat_native=16.1.0 gprbuild=26.0.1'`).
- **Important caveats in `setup-alire@v6.0.0`:**
  1. It invokes `actions/setup-node@v6` (Node 24), `actions/cache/{restore,save}@v5`, and a third-party step `mosteo-actions/alr-arch-checker@v1` ([`action.yml`](https://github.com/alire-project/setup-alire/blob/v6.0.0/action.yml)).
  2. It saves its cache **immediately at the end of `setup-alire`**, *before* your job runs `alr build` or `alr test`. Consequently, crate dependencies (`gnatprove=16.2.0` at ~494 MB compressed, `sparklib=16.1.0`, `aunit=26.0.0`) are **not** cached by `setup-alire` unless you either add a second `actions/cache` step or pass `cache: false` and manage caching yourself.

**Recommendation:** Option A (direct release zip + SHA-256 + `actions/cache@v4`) is simpler, matches the `tlc` job's supply-chain discipline in `.github/workflows/ci.yml`, avoids Node 24 setup overhead, and caches both the toolchain and crate dependencies cleanly. Option B (`alire-project/setup-alire@v6.0.0` with `cache: false` + explicit `actions/cache@v4`) is also completely viable if preferred.

---

### 1.2 Primary-Source Verification of Pinned Crates on Linux x86_64

Alire `v2.1.1` hardcodes its default community index branch as **`stable-1.4.0`** in [`src/alire/alire-index.ads` (`Community_Branch : constant String := "stable-1.4.0"`)](https://github.com/alire-project/alire/blob/v2.1.1/src/alire/alire-index.ads). Every required crate was verified directly against `alire-project/alire-index@stable-1.4.0`:

| Crate | Version | Role in Alire | `alire-index@stable-1.4.0` Manifest | Linux x86_64 Origin & Integrity Hash | Notes / Constraints |
|---|---|---|---|---|---|
| `gnat_native` | `16.1.0` | Toolchain (`alr toolchain --select`) | [`index/gn/gnat_native/gnat_native-16.1.0.toml`](https://github.com/alire-project/alire-index/blob/stable-1.4.0/index/gn/gnat_native/gnat_native-16.1.0.toml) | [`gnat-x86_64-linux-16.1.0-1.tar.gz`](https://github.com/alire-project/GNAT-FSF-builds/releases/tag/gnat-16.1.0-1)<br>`sha256:9f74f58a827a2ad40dd84c72a413e75ea52888e0d8f7e252fba4d26762402703` | `provides = ["gnat=16.1.0"]`. Sets Linux `PATH` (`bin`), `LIBRARY_PATH`, `LD_LIBRARY_PATH`, `LD_RUN_PATH` (`lib64`). |
| `gprbuild` | `26.0.1` | Toolchain (`alr toolchain --select`) | [`index/gp/gprbuild/gprbuild-26.0.1.toml`](https://github.com/alire-project/alire-index/blob/stable-1.4.0/index/gp/gprbuild/gprbuild-26.0.1.toml) | [`gprbuild-x86_64-linux-26.0.0-1.tar.gz`](https://github.com/alire-project/GNAT-FSF-builds/releases/tag/gprbuild-26.0.0-1) (99.3 MB)<br>`sha256:e3f27f2515ec04d963f6badade6595993b1c091ba15d1919a7c75aad1b7ed49b` | Pin explicitly alongside `gnat_native=16.1.0` so Alire never selects [`gprbuild-external.toml`](https://github.com/alire-project/alire-index/blob/stable-1.4.0/index/gp/gprbuild/gprbuild-external.toml) or drifts to a newer release. |
| `gnatprove` | `16.2.0` | Crate dependency (`alire.toml`) | [`index/gn/gnatprove/gnatprove-16.2.0.toml`](https://github.com/alire-project/alire-index/blob/stable-1.4.0/index/gn/gnatprove/gnatprove-16.2.0.toml) | [`gnatprove-x86_64-linux-16.2.0-1.tar.gz`](https://github.com/alire-project/GNAT-FSF-builds/releases/tag/gnatprove-16.2.0-1) (494.0 MB)<br>`sha256:dd9f64eb8c42cbac6344564e9197c2d4b4a7180db5aecbe7313c8a68f2099597` | **Not** an `alr toolchain` tool (`Alire.Toolchains.Tools` contains only `gnat` and `gprbuild` in [`alire-toolchains.ads`](https://github.com/alire-project/alire/blob/v2.1.1/src/alire/alire-toolchains.ads)). Added as a dependency in `alire.toml` (`gnatprove = "=16.2.0"` or `^16.2.0`). Prepends `${CRATE_ROOT}/bin` to `PATH`. |
| `sparklib` | `16.1.0` | Crate dependency (`alire.toml`) | [`index/sp/sparklib/sparklib-16.1.0.toml`](https://github.com/alire-project/alire-index/blob/stable-1.4.0/index/sp/sparklib/sparklib-16.1.0.toml) | `git+https://github.com/AdaCore/SPARKlib`<br>commit `6d13c7145fa5e4cac6eb6d1ffe78f9a2bccbed7f` | `[[depends-on]] gnat = ">=16"`, `[[forbids]] gnatprove = "<16"`. Pin as `sparklib = "=16.1.0"` (or `^16.1.0`): [`sparklib-15.1.0.toml`](https://github.com/alire-project/alire-index/blob/stable-1.4.0/index/sp/sparklib/sparklib-15.1.0.toml) has no `gnat >= 16` constraint, which is why unpinned `alr with sparklib` resolved to `15.1.0` on macOS. Runs `post-fetch` `sed -i -e` actions (clean on GNU `sed` on Linux). |
| `aunit` | `26.0.0` | Crate dependency (`alire.toml`) | [`index/au/aunit/aunit-26.0.0.toml`](https://github.com/alire-project/alire-index/blob/stable-1.4.0/index/au/aunit/aunit-26.0.0.toml) | [`AdaCore/aunit` `v26.0.0.zip`](https://github.com/AdaCore/aunit/archive/refs/tags/v26.0.0.zip)<br>`sha512:b882e96a4b2cbc2d0d3838e14f2c7b6e576d6d7ccf88fe3562b1fbca61a2ebfd4e8b3379dd5c3fb3140949cda69526c8696fe3b7a6c6748fe93f116213276b39` | Source crate (`project-files = ["lib/gnat/aunit.gpr"]`), zero external dependencies. |

#### Resolution Check
- `gnat_native=16.1.0` provides `gnat=16.1.0`, satisfying `sparklib=16.1.0`'s `gnat = ">=16"`.
- `gnatprove=16.2.0` satisfies `sparklib=16.1.0`'s `[[forbids]] gnatprove = "<16"`.
- Neither `aunit=26.0.0`, `gnatprove=16.2.0`, `gnat_native=16.1.0`, nor `gprbuild=26.0.1` declares any system (`apt`) or external crate dependencies in `alire-index@stable-1.4.0`.
- In [`AdaCore/SPARKlib/sparklib.gpr` at commit `6d13c7145fa5e4cac6eb6d1ffe78f9a2bccbed7f`](https://github.com/AdaCore/SPARKlib/blob/6d13c7145fa5e4cac6eb6d1ffe78f9a2bccbed7f/sparklib.gpr#L24-L30), `sparklib.gpr` checks `external ("GPR_TOOL", "")` and sets `for Externally_Built use "True"` when `GPR_TOOL = "gnatprove"`. GNATprove sets `GPR_TOOL=gnatprove` automatically, so SPARKlib units are never re-proved by `alr gnatprove`.

---

### 1.3 Linux System (`apt`) Packages & glibc Requirement

**No `apt-get install` step is needed on `ubuntu-latest` (Ubuntu 26.04) or `ubuntu-24.04`:**

1. **`gnatprove=16.2.0` bundles its own GMP, Why3, Alt-Ergo, CVC5, Z3, and internal GPRbuild/GCC:** In [`alire-project/GNAT-FSF-builds/specs/spark2014.anod` at tag `gnatprove-16.2.0-1`](https://github.com/alire-project/GNAT-FSF-builds/blob/gnatprove-16.2.0-1/specs/spark2014.anod#L39-L215), the packaged `libexec/spark` tree embeds:
   - `gmp_shared` (GMP 6.3.0 built by [`specs/gmp.anod`](https://github.com/alire-project/GNAT-FSF-builds/blob/gnatprove-16.2.0-1/specs/gmp.anod)),
   - `why3` (`gnatwhy3`, `why3*`), `alt-ergo`, `gprbuild`, and `base_gcc` (`gcc`, `gnatbind`, `gnatls`),
   - `cvc5-1.4.2-Linux-x86_64-static.zip` (static binary),
   - `z3-5.4.1-x64-glibc-2.39.zip`.
   Therefore, `libgmp-dev` is **not** required via `apt`.
2. **`gnat_native=16.1.0` links GMP, MPFR, MPC, and ISL statically:** [`alire-project/GNAT-FSF-builds/specs/gcc.anod` at tag `gnat-16.1.0-1`](https://github.com/alire-project/GNAT-FSF-builds/blob/gnat-16.1.0-1/specs/gcc.anod#L66-L77) builds against static `gmp`, `mpfr`, `mpc`, and `isl` artifacts (`--disable-shared --enable-static` in [`specs/gmp.anod`](https://github.com/alire-project/GNAT-FSF-builds/blob/gnatprove-16.2.0-1/specs/gmp.anod#L52-L55)).
3. **Host utilities needed by `alr` and `sparklib` (`git`, `unzip`, `sed`, `tar`, `curl`, `python3`)** are all preinstalled on GitHub Actions Ubuntu images ([`Ubuntu2604-Readme.md`](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2604-Readme.md), [`Ubuntu2404-Readme.md`](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md)).
4. **CRITICAL glibc floor (`ubuntu-22.04` will fail):** The [`gnatprove-16.2.0-1` release notes](https://github.com/alire-project/GNAT-FSF-builds/releases/tag/gnatprove-16.2.0-1) explicitly warn:
   > *"Warning: the z3 binary has a minimum glibc requirement on the Linux platform, that we do not control: `glibc>=2.38` on x86_64, `glibc>=2.39` on aarch64."*
   And `spark2014.anod` specifically bundles `z3-5.4.1-x64-glibc-2.39.zip`. Do **not** run on `ubuntu-22.04` (glibc 2.35, also being deprecated per [`actions/runner-images#14254`](https://github.com/actions/runner-images/issues/14254)). Both `ubuntu-24.04` (glibc 2.39) and `ubuntu-latest` (= Ubuntu 26.04 since November 2026 per [`actions/runner-images/README.md`](https://github.com/actions/runner-images/blob/main/README.md)) satisfy this floor.

---

## 2. Caching & Non-Interactive `alr test`

### 2.1 Official Alire 2.1.1 Directories on Linux

Verified directly in Alire `v2.1.1` source ([`alire-platforms-folders__linux.adb`](https://github.com/alire-project/alire/blob/v2.1.1/src/alire/os_linux/alire-platforms-folders__linux.adb), [`alire-platforms-common.ads`](https://github.com/alire-project/alire/blob/v2.1.1/src/alire/alire-platforms-common.ads), [`alire-cache.adb`](https://github.com/alire-project/alire/blob/v2.1.1/src/alire/alire-cache.adb), [`alire-toolchains.adb`](https://github.com/alire-project/alire/blob/v2.1.1/src/alire/alire-toolchains.adb), [`alire-settings-builtins.ads`](https://github.com/alire-project/alire/blob/v2.1.1/src/alire/alire-settings-builtins.ads), [`doc/settings.md`](https://github.com/alire-project/alire/blob/v2.1.1/doc/settings.md)):

| Directory (default on Linux) | Override | What Alire 2.1.1 stores there |
|---|---|---|
| `~/.config/alire` (`$XDG_CONFIG_HOME/alire`) | `ALIRE_SETTINGS_DIR` or `alr -s <dir>` (`ALR_CONFIG` is deprecated for 3.0) | Global `settings.toml`, cloned `indexes/community` (`stable-1.4.0`) |
| `~/.local/share/alire` (`$XDG_DATA_HOME/alire`) | `cache.dir` setting (`toolchain.dir` for toolchains only) | **Global cache (`Alire.Cache.Path`):** `toolchains/` (`gnat_native`, `gprbuild`), `releases/` (fetched `gnatprove`, `sparklib`, `aunit`), and `builds/` (compiled shared dependency builds — **`dependencies.shared` defaults to `True`** in `alire-settings-builtins.ads:29-35`) |
| `~/.cache/alire` | *(none on Linux)* | **NOT used by Alire 2.1.1 on Linux.** `Alire.Platforms.Folders.Cache` returns `XDG_Data_Home` (`~/.local/share/alire`), not `XDG_CACHE_HOME`. (`setup-alire` lists `~/.cache/alire` only for Alire 1.x / Windows MSYS2 compatibility.) |
| `ada/alire/` (workspace folder) | — | Per-workspace metadata (`config/`, `flags/`, `alr_test_local.log`, `alr_test_local.xml`, and `cache/dependencies/` only if `dependencies.shared = false`) |

### 2.2 Recommended GitHub Actions `actions/cache` Paths & Keys

Because `gnatprove-x86_64-linux-16.2.0-1.tar.gz` alone is ~494 MB compressed (~1.2+ GB extracted) and `gnat_native` + `gprbuild` add ~250+ MB compressed, caching `~/.local/share/alire` and `~/.config/alire` avoids downloading ~750 MB on every CI run.

With Option A (direct `alr` download to `~/.local/alr-2.1.1`), use **one or two** `actions/cache@v4` entries:

- **Single combined cache (simplest, works cleanly with `dependencies.shared = true`):**
  ```yaml
  - name: Cache Alire binary, settings, toolchain, and crates
    uses: actions/cache@v4
    with:
      path: |
        ~/.local/alr-${{ env.ALR_VERSION }}
        ~/.config/alire
        ~/.local/share/alire
      key: alire-${{ runner.os }}-${{ runner.arch }}-${{ env.ALR_VERSION }}-${{ env.GNAT_VERSION }}-${{ env.GPRBUILD_VERSION }}-${{ hashFiles('ada/alire.toml', 'ada/alire.lock') }}
      restore-keys: |
        alire-${{ runner.os }}-${{ runner.arch }}-${{ env.ALR_VERSION }}-${{ env.GNAT_VERSION }}-${{ env.GPRBUILD_VERSION }}-
  ```
  - On a **full hit**, `alr`, the community index, `gnat_native=16.1.0`, `gprbuild=26.0.1`, `gnatprove=16.2.0`, `sparklib=16.1.0`, and `aunit=26.0.0` (including prebuilt shared dependency artifacts under `~/.local/share/alire/builds`) are all restored immediately.
  - On a **prefix restore-key hit** (when `ada/alire.toml` or `ada/alire.lock` changes), `alr` and the toolchain are still restored and only changed crates are fetched, then the new key is saved at job completion.
  - **Cache size note:** GitHub Actions caches allow up to 10 GB total per repository with 7-day LRU eviction; one Linux Alire+GNATprove cache entry is ~1.5–2.0 GB uncompressed (~650–800 MB zstd-compressed), comfortably inside the limit. Do **not** include `ada/alire/` (contains ephemeral `alr_test_local.log`) or `ada/obj/` in the Alire toolchain/crate cache.
  - **If using `setup-alire@v6.0.0`:** pass `cache: false` to `setup-alire` and use the `actions/cache@v4` block above (adding `./alire_install` to `path:`), OR keep `setup-alire`'s cache for the toolchain and add a second `actions/cache@v4` step for `~/.local/share/alire/releases` and `~/.local/share/alire/builds` keyed on `hashFiles('ada/alire.toml', 'ada/alire.lock')`.

### 2.3 Non-Interactive Flags & Settings

- **There is NO `ALR_NO_INTERACTIVE` or `ALR_NON_INTERACTIVE` environment variable in Alire 2.1.1.** [`src/alire/alire-environment.ads`](https://github.com/alire-project/alire/blob/v2.1.1/src/alire/alire-environment.ads) defines only `ALR_CONFIG`, `ALIRE_SETTINGS_DIR`, `ALR_TESTSUITE`, `ALR_TESTSUITE_ALLOW`, and `ALR_TRACEBACK_ENABLED`.
- **Global CLI switch:** `-n` / `--non-interactive` (`CLIC.User_Input.Not_Interactive` in [`src/alr/alr-commands.adb:178-181`](https://github.com/alire-project/alire/blob/v2.1.1/src/alr/alr-commands.adb#L178-L181)).
- **Automatic non-TTY fallback:** [`CLIC.User_Input.Query`](https://github.com/alire-project/clic/blob/master/src/clic-user_input.adb#L66-L70) checks `if Not_Interactive or else not TTY.Is_TTY then return Use_Default; end if;`. On GitHub Actions runners (no TTY), queries therefore pick defaults automatically — **but** on a developer's local terminal a TTY *is* attached, and `alr test`'s in-process `CLIC.User_Input.Not_Interactive := True` ([`alr-commands-test.adb:658`](https://github.com/alire-project/alire/blob/v2.1.1/src/alr/alr-commands-test.adb)) is **not** exported to child `alr` subprocesses. Therefore:
  1. In CI setup, run:
     ```bash
     alr -n settings --global --set index.auto_update_asked true
     alr -n toolchain --select gnat_native=16.1.0 gprbuild=26.0.1
     alr -n toolchain --disable-assistant
     ```
  2. In `ada/alire.toml` `[[actions]]`, pass `-n` explicitly on every nested `alr` command (`["alr", "-n", "exec", ...]`, `["alr", "-n", "gnatprove", ...]`).

### 2.4 How `alr test` Runs `[[actions]]` (type `test`) and Nested `alr exec` / `alr gnatprove`

Verified directly from [`src/alr/alr-commands-test.adb`](https://github.com/alire-project/alire/blob/v2.1.1/src/alr/alr-commands-test.adb), [`src/alire/alire-properties-actions-executor.adb`](https://github.com/alire-project/alire/blob/v2.1.1/src/alire/alire-properties-actions-executor.adb), [`src/alr/alr-commands-exec.adb`](https://github.com/alire-project/alire/blob/v2.1.1/src/alr/alr-commands-exec.adb), and [`doc/catalog-format-spec.md`](https://github.com/alire-project/alire/blob/v2.1.1/doc/catalog-format-spec.md):

1. **No implicit build and no toolchain environment:** When any `[[actions]]` entry has `type = "test"`, `alr test` skips its default `alr build --release` and enters `Custom_Test` ([`alr-commands-test.adb:319-346`](https://github.com/alire-project/alire/blob/v2.1.1/src/alr/alr-commands-test.adb#L319-L346)). Its source comment states verbatim:
   > *"Note that no environment is set up, the test action should do it if needed (e.g. through `alr exec --`)."*
2. **Working directory & direct exec (no shell):** Each `[[actions]]` entry runs sequentially in the crate root (`ada/`, or the optional `directory = "..."` relative path), spawning `command[0]` directly via `Unchecked_Spawn_And_Capture` (no `/bin/sh -c` wrapper, so no shell globs, `&&`, or `$VAR` expansion) and aborting immediately on the first non-zero exit code ([`alire-properties-actions-executor.adb:75-160`](https://github.com/alire-project/alire/blob/v2.1.1/src/alire/alire-properties-actions-executor.adb)).
3. **Nested `alr -n exec` and `alr -n gnatprove` work cleanly in CI** because `alr` itself is on `PATH` and each child invocation exports the crate build environment (`Cmd.Root.Export_Build_Environment` in [`alr-commands-exec.adb:33`](https://github.com/alire-project/alire/blob/v2.1.1/src/alr/alr-commands-exec.adb#L33)) independently.
4. **CRITICAL constraint on `alr gnatprove` and `project-files`:**
   - `alr gnatprove` is a built-in alias for `alr exec -P1 -- gnatprove` ([`src/alr/alr-commands.adb:127-132`](https://github.com/alire-project/alire/blob/v2.1.1/src/alr/alr-commands.adb#L127-L132)).
   - `alr exec -P1` inserts `-P <PROJECT_FILE>` at argument position 1, and **aborts with `"More than 1 project file declared for this crate."`** if `project-files` in `alire.toml` has more than one entry ([`src/alr/alr-commands-exec.adb:51-58`](https://github.com/alire-project/alire/blob/v2.1.1/src/alr/alr-commands-exec.adb#L51-L58)).
   - Therefore, `ada/alire.toml` **must** declare only `project-files = ["bridge.gpr"]` (omitting `tests/tests.gpr`, which is non-SPARK per ADR-0014 anyway), and build/run tests via `alr -n exec -- gprbuild -P tests/tests.gpr`.
5. **CRITICAL CI logging behavior of `alr test`:**
   - `alr test` captures all action stdout/stderr (`Capture => True, Err_To_Out => True`) and lowers `Alire.Log_Level` from `Info` to `Warning` during execution, writing the captured output to `ada/alire/alr_test_local.log` (and a JUnit XML report to `ada/alire/alr_test_local.xml`) ([`alr-commands-test.adb:335,451-459,493-528`](https://github.com/alire-project/alire/blob/v2.1.1/src/alr/alr-commands-test.adb)).
   - On failure without `-v`, `alr test` exits non-zero but prints only `"Local test of ... failed. Check alire/alr_test_local.log for details."` — hiding compiler, AUnit, GNATprove, and scenariocheck diagnostics!
   - **CI fix:** Run `alr -n -v test` (which prints `Trace.Detail (Output.Flatten)` on both pass and fail) **and/or** dump `ada/alire/alr_test_local.log` in an `if: always()` step.

---

## 3. GNATprove CI Budget & Reproducibility

### 3.1 Exact Semantics of ADR-0014 Flags

Verified against AdaCore's SPARK User's Guide ([`how_to_run_gnatprove.rst`](https://github.com/AdaCore/spark2014/blob/master/docs/ug/en/source/how_to_run_gnatprove.rst) / [online HTML](https://docs.adacore.com/spark2014-docs/html/ug/en/source/how_to_run_gnatprove.html)) and GNATprove's driver source ([`src/gnatprove/configuration.adb`](https://github.com/AdaCore/spark2014/blob/master/src/gnatprove/configuration.adb)):

- **`--mode=all`**: Runs flow analysis and formal proof.
- **`--level=2`**: Expands verbatim in [`configuration.adb:104-109`](https://github.com/AdaCore/spark2014/blob/master/src/gnatprove/configuration.adb#L104-L109) and [`how_to_run_gnatprove.rst:307-308`](https://github.com/AdaCore/spark2014/blob/master/docs/ug/en/source/how_to_run_gnatprove.rst#L307-L308) to:
  ```text
  --prover=cvc5,z3,altergo --timeout=5 --memlimit=1000 --steps=0 --counterexamples=on
  ```
  Any explicitly passed underlying switch (`--prover`, `--timeout`, `--steps`, `--memlimit`, `--counterexamples`) overrides the value implied by `--level=2` ([`how_to_run_gnatprove.rst:314-316`](https://github.com/AdaCore/spark2014/blob/master/docs/ug/en/source/how_to_run_gnatprove.rst#L314-L316)).
- **`--checks-as-errors=on --warnings=error`**: Causes `gnatprove` to return a non-zero exit code on any unproved check message or any warning; without them, `gnatprove` exits 0 even when checks are unproved or warnings are emitted ([`how_to_run_gnatprove.rst:391-397`](https://github.com/AdaCore/spark2014/blob/master/docs/ug/en/source/how_to_run_gnatprove.rst#L391-L397)).

### 3.2 Parallelism: `-j0` (NOT `--jobs=0`) on Standard `ubuntu-latest` Runners

- **Switch syntax:** [`configuration.adb:688-692, 1944, 4637-4643`](https://github.com/AdaCore/spark2014/blob/master/src/gnatprove/configuration.adb#L688-L692) defines **only `-j`** (`Sw_J`, `Short => "-j"`, no long switch `--jobs`), defaulting to **`1` (single-core)**. Passing `--jobs=0` will error out. Passing **`-j0`** sets `Result.Parallel := Natural (System.Multiprocessors.Number_Of_CPUs)`.
- **GitHub Actions runner hardware** ([GitHub Docs — Standard GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)):
  - **Public repositories** (`Alef-Keuffer/liftbridge-controller` is **PUBLIC**): `ubuntu-latest` / `ubuntu-24.04` / `ubuntu-26.04` provides **4 vCPUs, 16 GB RAM, 14 GB SSD** (x64).
  - **Private repositories** (e.g., private student forks): **2 vCPUs, 8 GB RAM, 14 GB SSD** (x64).
- **Memory & parallelism budget:** At `--level=2`, each prover is capped at `--memlimit=1000` (1,000 MB). With `-j0`, worst-case prover memory is ~4 GB on 4-core/16 GB public runners and ~2 GB on 2-core/8 GB private runners — leaving ample headroom. **`-j0` is therefore both safe and faster than a fixed count**, automatically scaling to 4 cores in CI, 2 cores on private forks, and all cores on developer laptops.
- **Note on `-U`:** [`how_to_run_gnatprove.rst:259-265`](https://github.com/AdaCore/spark2014/blob/master/docs/ug/en/source/how_to_run_gnatprove.rst#L259-L265) notes that when a project has a `Main` attribute (`bridge.gpr`) with linear unit dependencies, `-j` alone may serialize units unless `-U` is also passed. Because `sparklib.gpr` sets `Externally_Built use "True"` under `GPR_TOOL=gnatprove`, `-U` analyzes all units of `bridge.gpr` in parallel without re-proving SPARKlib.

### 3.3 `--steps` vs `--timeout` Reproducibility & Linux `--memlimit` Enforcement

- **Reproducibility:** Because `--level=2` sets `--timeout=5 --steps=0`, proof outcomes depend on wall-clock speed and shared CI runner jitter. The SPARK User's Guide explicitly warns ([`how_to_run_gnatprove.rst:237-240, 318-322`](https://github.com/AdaCore/spark2014/blob/master/docs/ug/en/source/how_to_run_gnatprove.rst#L318-L322)):
  > *"Note that using `--level` does not provide results that are reproducible across different machines. For nightly builds or shared repositories, consider using the `--steps` or `--replay` switches instead. The number of steps required to prove an example can be accessed by running GNATprove with the option `--report=statistics`."*
  - This directly validates ADR-0014's policy: start with `--level=2 -j0`, and if shared-runner load causes any VC timeout flakiness, add `--steps=<N>` (sized from `--report=statistics`, which overrides `--level=2`'s `--steps=0` while keeping `--prover=cvc5,z3,altergo` and `--memlimit=1000`) or raise individual units in `Proof_Switches` in `bridge.gpr` with a justifying comment.
  - Note: `--level=2` also turns on `--counterexamples=on`, which only runs extra queries when a check is *unproved* (so it adds zero overhead on passing proofs, and gives helpful diagnostics when a proof fails).
- **Linux vs macOS `--memlimit` asymmetry:** [`how_to_run_gnatprove.rst:267-270`](https://github.com/AdaCore/spark2014/blob/master/docs/ug/en/source/how_to_run_gnatprove.rst#L267-L270) explicitly states:
  > *"The `--memlimit` switch is currently ineffective on the Mac OS X operating system, due to limitations of the underlying system call on that system."*
  On Linux, `--memlimit=1000` **is** enforced. A heavy functional-container proof that exceeds 1 GB RAM can therefore succeed on macOS arm64 and fail on Linux CI (remediable per unit via `Proof_Switches` in `bridge.gpr` with `--memlimit=2000` or `--level=3`, per ADR-0014).

### 3.4 Proof Caching & CI Artifacts

- **File-system proof cache (`--memcached-server=file:<dir>`):** Verified in [`how_to_use_gnatprove_in_a_team.rst:526-550`](https://github.com/AdaCore/spark2014/blob/master/docs/ug/en/source/how_to_use_gnatprove_in_a_team.rst#L526-L550) ([online HTML](https://docs.adacore.com/spark2014-docs/html/ug/en/source/how_to_use_gnatprove_in_a_team.html)):
  - Accepts `--memcached-server=file:<existing_directory>` (no memcached daemon needed).
  - Caches **only conclusive proof results**; timeouts, OOMs, and interrupted prover runs are never cached, and limits (`--timeout`, `--memlimit`) are part of the cache key.
  - The directory grows monotonically over time and must be rotated/pruned periodically (e.g., keyed by week or `gnatprove` version + `hashFiles('ada/src/**')` with a prefix `restore-keys`).
  - **Recommendation for `ada/`:** Do **not** add `--memcached-server` to `alire.toml` initially (it requires an existing directory path and adds cache churn). Start without a proof cache — with `-j0` on 4 vCPUs, a small crate of ~15–20 SPARK packages typically proves in tens of seconds — and only add a CI-only `--memcached-server=file:~/.cache/gnatprove` cache if proof time exceeds ~2–3 minutes.
- **Failure artifacts:** GNATprove writes summary output to `<Object_Dir>/gnatprove/gnatprove.out` ([`how_to_use_gnatprove_in_a_team.rst:61-63`](https://github.com/AdaCore/spark2014/blob/master/docs/ug/en/source/how_to_use_gnatprove_in_a_team.rst#L61-L63)). Uploading `ada/alire/alr_test_local.log` and `ada/obj/gnatprove/gnatprove.out` (plus `ada/target/scenarios/` if present) on `failure()` makes CI debugging effortless.

---

## 4. Platform Parity: Linux x86_64 vs macOS arm64

All runtime behaviors below were verified directly against GCC's GNAT runtime library (`gcc-mirror/gcc`, [`gcc/ada/Makefile.rtl`](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/Makefile.rtl)):

- **Linux x86_64** (`Makefile.rtl:2886-2915`): uses `s-taprop__linux.adb`, `s-osinte__linux.ads`, `s-osinte__posix.adb`, `s-osprim__posix.adb`, `s-tpopmo.adb`.
- **macOS arm64** (`Makefile.rtl:3035-3050, 3128-3142`): uses `s-taprop__posix.adb`, `s-osinte__darwin.ads`, `s-osinte__darwin.adb`, `s-osprim__darwin.adb`, `s-tpopmo.adb`.

### 4.1 `pragma Profile (Jorvik)`

Jorvik (Ada 2022 RM D.13; [SPARK UG `concurrency.rst:28-52`](https://github.com/AdaCore/spark2014/blob/master/docs/ug/en/source/concurrency.rst#L28-L52)) implies `Task_Dispatching_Policy (FIFO_Within_Priorities)` and `Locking_Policy (Ceiling_Locking)`.

- **Linux x86_64 (`s-taprop__linux.adb`):**
  - **Ceiling locking without root:** [`Get_Ceiling_Support` (`s-taprop__linux.adb:220-247`)](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/libgnarl/s-taprop__linux.adb#L220-L247) returns `True` only if `geteuid() = 0` or `CAP_SYS_NICE` is set. On GitHub Actions `ubuntu-latest` (unprivileged `runner` user, no `CAP_SYS_NICE`), `Ceiling_Support` is `False`, so [`Initialize_Lock` (`s-taprop__linux.adb:371-379`)](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/libgnarl/s-taprop__linux.adb#L371-L379) **silently skips `PTHREAD_PRIO_PROTECT`** and initializes plain mutexes.
  - **`SCHED_FIFO` without root:** [`Set_Priority` (`s-taprop__linux.adb:674-724`)](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/libgnarl/s-taprop__linux.adb#L674-L724) calls `pthread_setschedparam(..., SCHED_FIFO, ...)` and explicitly accepts `EPERM` (`pragma Assert (Result in 0 | EPERM | EINVAL)`), leaving threads on `SCHED_OTHER` without crashing.
  - **Implication for `ada/`:** Jorvik executables compile, bind, and run cleanly on unprivileged `ubuntu-latest` without `sudo` or `setcap`. Runtime ceiling-violation checks (`Program_Error`) will not trigger on unprivileged Linux, which is fully acceptable under ADR-0014 because GNATprove statically proves absence of ceiling-priority violations on every CI run.
- **macOS arm64 (`s-taprop__posix.adb`):** [`Initialize_Lock` (`s-taprop__posix.adb:336-343`)](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/libgnarl/s-taprop__posix.adb#L336-L343) and [`Set_Priority` (`s-taprop__posix.adb:590-615`)](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/libgnarl/s-taprop__posix.adb#L590-L615) invoke `PTHREAD_PRIO_PROTECT` and `pthread_setschedparam` unconditionally and assert `Result = 0`.

### 4.2 `GNAT.OS_Lib.OS_Exit`

- **Identical implementation on Linux and macOS:** `GNAT.OS_Lib` renames `System.OS_Lib`. [`s-os_lib.adb:2498-2514`](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/libgnat/s-os_lib.adb#L2498-L2514) calls `__gnat_os_exit`, which in [`gcc/ada/adaint.c:2855-2858`](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/adaint.c#L2855-L2858) calls standard C `exit (status)` (not `_exit`).
- **Behavioral contract ([`s-os_lib.ads:1055-1061`](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/libgnat/s-os_lib.ads#L1055-L1061)):** All Ada tasks terminate abruptly with **no Ada finalization or Ada cleanup**, while C `atexit` handlers and `stdio` flushes run.
- **Required discipline for `ada/`:** Because `exit()` tears down C `stdio`/heap state while Jorvik tasks are still alive in the background, always:
  1. Wait for `stop()` to return (guaranteeing all controller and fake-hardware tasks have acknowledged stop and perform no further sends, receives, or `Ada.Text_IO` calls — only idle `delay until` polling),
  2. Explicitly `Ada.Text_IO.Close` the actual log file and `Ada.Text_IO.Flush` standard output,
  3. Only then call the `OS_Exit` wrapper.

### 4.3 `Ada.Real_Time.Clock` & `Tick` Resolution

- **Representation (`a-reatim.ads:53-60, 176-179`):** On both 64-bit Linux x86_64 and macOS arm64, `Ada.Real_Time.Time_Unit = 10#1.0#E-9` (1 ns) and `Tick = Time_Span (RT_Resolution)` ([`a-reatim.ads`](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/libgnarl/a-reatim.ads#L53-L68)).
- **Underlying OS clock (`s-tpopmo.adb:64-86`, `s-oscons-tmplt.c:2001-2027`):**
  - **Linux x86_64:** `CLOCK_RT_Ada` is **`CLOCK_MONOTONIC`** ([`s-oscons-tmplt.c:2001-2018`](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/s-oscons-tmplt.c#L2001-L2018)). `Ada.Real_Time.Clock` calls `clock_gettime(CLOCK_MONOTONIC, ...)`, `Tick` calls `clock_getres(CLOCK_REALTIME, ...)` (1 ns on Linux), and task `delay until` uses `pthread_condattr_setclock(..., CLOCK_MONOTONIC)` — strictly monotonic and immune to wall-clock/NTP adjustments.
  - **macOS arm64:** `CLOCK_RT_Ada` defaults to `CLOCK_REALTIME` ([`s-oscons-tmplt.c:2022`](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/s-oscons-tmplt.c#L2022)), and [`s-osinte__darwin.adb:53-79`](https://github.com/gcc-mirror/gcc/blob/master/gcc/ada/libgnarl/s-osinte__darwin.adb#L53-L79) implements `clock_gettime` via `gettimeofday()` (1 µs resolution).
- **Parity verdict:** Linux has strictly *better* clock monotonicity and resolution (1 ns vs 1 µs) than macOS. Both easily satisfy `SPEC.md` section 3.4 / `TEST.md` section 3.4 (`>= 1 µs` precision, `fine_per_ms >= 1_000`). Computing elapsed fine units in microseconds (`fine_per_ms = 1_000`) or nanoseconds (`fine_per_ms = 1_000_000`) via integer division on `Ada.Real_Time.Time_Span` works identically on both platforms.

### 4.4 Invoking `python3 ../scenariocheck/scenariocheck.py` from `alr test`

- **Runner Python 3 version:**
  - As of November 2026, `ubuntu-latest` maps to **Ubuntu 26.04** ([`actions/runner-images/README.md`](https://github.com/actions/runner-images/blob/main/README.md), [`actions/runner-images#14748`](https://github.com/actions/runner-images/issues/14748)), which preinstalls **Python 3.14.4** ([`Ubuntu2604-Readme.md`](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2604-Readme.md)).
  - `ubuntu-24.04` preinstalls **Python 3.12.3** ([`Ubuntu2404-Readme.md`](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md)).
  - Both exceed `TEST.md` section 3.2's `Python >= 3.8` requirement.
- **Python 3.14 compatibility of the repo's checkers:** Audited all imports across [`scenariocheck/scenariocheck.py`](../../scenariocheck/scenariocheck.py), [`safetycheck/safetycheck.py`](../../safetycheck/safetycheck.py), and [`tracecheck/tracecheck.py`](../../tracecheck/tracecheck.py): they import only `re`, `sys`, `pathlib.Path`, and `typing.{FrozenSet, NamedTuple, Optional}` — zero deprecated/removed stdlib modules, fully compatible with Python 3.8–3.14.
- **Clean invocation from `ada/alire.toml`:** Because `alr test` runs each `[[actions]]` entry in `cwd = ada/` *without* `alr exec`'s environment ([`alr-commands-test.adb:319-338`](https://github.com/alire-project/alire/blob/v2.1.1/src/alr/alr-commands-test.adb#L319-L338)), invoking `python3` **directly** (NOT via `alr exec`):
  ```toml
  [[actions]]
  type = "test"
  command = ["python3", "../scenariocheck/scenariocheck.py", "../scenarios", "target/scenarios"]
  ```
  runs the host system's `python3` without `gnat_native`'s `LD_LIBRARY_PATH` (`${CRATE_ROOT}/lib64`) prepended, avoiding any risk of `libstdc++` / `libgcc_s` library shadowing in Python.

---

## 5. Concrete Blueprint for `.github/workflows/ci.yml` and `ada/alire.toml` (Input to #122)

### 5.1 `ada/alire.toml` Test Actions Pattern

```toml
project-files = ["bridge.gpr"]

[[depends-on]]
aunit = "=26.0.0"
gnatprove = "=16.2.0"
sparklib = "=16.1.0"

[[actions]]
type = "test"
command = ["alr", "-n", "exec", "--", "gprbuild", "-P", "bridge.gpr", "-j0"]

[[actions]]
type = "test"
command = ["alr", "-n", "exec", "--", "gprbuild", "-P", "tests/tests.gpr", "-j0"]

[[actions]]
type = "test"
command = ["alr", "-n", "exec", "--", "./tests/bin/test_runner"]

[[actions]]
type = "test"
command = ["alr", "-n", "gnatprove", "--mode=all", "--level=2", "-j0", "--checks-as-errors=on", "--warnings=error"]

[[actions]]
type = "test"
command = ["python3", "../scenariocheck/scenariocheck.py", "../scenarios", "target/scenarios"]
```

*(Exact binary paths and `gprbuild` flags like `-p` / `-gnatwa -gnatwe` in `bridge.gpr` and `tests/tests.gpr` are finalized in #122.)*

### 5.2 CI Job Sketch (`.github/workflows/ci.yml`)

```yaml
  ada:
    runs-on: ubuntu-latest
    env:
      ALR_VERSION: 2.1.1
      ALR_SHA256: 09c66bcd8c35dd4b97b72c3d9b76e44caa6964a2db35aba069f396f00f1f64c7
      GNAT_VERSION: 16.1.0
      GPRBUILD_VERSION: 26.0.1
    steps:
      - uses: actions/checkout@v4
      - name: Cache Alire binary, toolchain, and crates
        id: cache-alire
        uses: actions/cache@v4
        with:
          path: |
            ~/.local/alr-${{ env.ALR_VERSION }}
            ~/.config/alire
            ~/.local/share/alire
          key: alire-${{ runner.os }}-${{ runner.arch }}-${{ env.ALR_VERSION }}-${{ env.GNAT_VERSION }}-${{ env.GPRBUILD_VERSION }}-${{ hashFiles('ada/alire.toml', 'ada/alire.lock') }}
          restore-keys: |
            alire-${{ runner.os }}-${{ runner.arch }}-${{ env.ALR_VERSION }}-${{ env.GNAT_VERSION }}-${{ env.GPRBUILD_VERSION }}-
      - name: Install Alire ${{ env.ALR_VERSION }}
        run: |
          if [ ! -x "$HOME/.local/alr-${ALR_VERSION}/bin/alr" ]; then
            ZIP="alr-${ALR_VERSION}-bin-x86_64-linux.zip"
            curl -fsSL -o "/tmp/${ZIP}" \
              "https://github.com/alire-project/alire/releases/download/v${ALR_VERSION}/${ZIP}"
            echo "${ALR_SHA256}  /tmp/${ZIP}" | sha256sum -c -
            mkdir -p "$HOME/.local/alr-${ALR_VERSION}"
            unzip -qo "/tmp/${ZIP}" -d "$HOME/.local/alr-${ALR_VERSION}"
            rm -f "/tmp/${ZIP}"
          fi
          echo "$HOME/.local/alr-${ALR_VERSION}/bin" >> "$GITHUB_PATH"
      - name: Configure Alire toolchain
        run: |
          alr -n settings --global --set index.auto_update_asked true
          alr -n toolchain --select "gnat_native=${GNAT_VERSION}" "gprbuild=${GPRBUILD_VERSION}"
          alr -n toolchain --disable-assistant
          alr --version
          alr -n toolchain
      - name: Build, test, prove, and check scenarios
        working-directory: ada
        run: alr -n -v test
      - name: Print Alire test log on failure
        if: failure()
        run: |
          if [ -f ada/alire/alr_test_local.log ]; then
            cat ada/alire/alr_test_local.log
          fi
```
