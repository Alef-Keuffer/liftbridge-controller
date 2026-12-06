# SPARKlib 16.1.0 and GNATprove 16.2.0 Jorvik Idioms for Bounded Queues, `Ada.Real_Time`, and Project Scoping

**Wayfinder ticket:** #119 (parent map #117, unblocks #121 and #123)  
**Date:** 2026-12-06  
**Scope:** Primary-source verification of the exact SPARK 2022 / Jorvik idioms needed to satisfy [ADR-0014](../adr/0014-ada-implementation-is-spark-throughout.md) and `TEST.md` section 3.4 with zero `pragma Annotate (GNATprove, ...)`, zero `pragma Assume`, and zero warnings under `--mode=all --level=2 --checks-as-errors=on --warnings=error`.  
**Verified toolchain (local macOS arm64 + upstream primary sources):** `gnat_native=16.1.0`, `gprbuild=26.0.1`, `gnatprove=16.2.0`, `sparklib=16.1.0`, `aunit=26.0.0`. Every code idiom below was both derived from primary sources (Ada 2022 RM, SPARK LRM/UG, SPARKlib 16.1.0 `.ads`/`.adb`, GNAT 16.1.0/16.2.0 `a-reatim.ads`/`.adb`, GNATprove 16.2.0 `ada__model.mlw` and `AdaCore/spark2014` sources) and empirically compiled, executed, and proved with `gnatprove --mode=all --level=2 --checks-as-errors=on --warnings=error` (231/231 checks proved, 0 warnings, 0 `Annotate`, 0 `Assume`).

---

## Executive Summary & Key Surprises

Primary-source inspection plus direct verification against GNAT 16.1.0 + GNATprove 16.2.0 + SPARKlib 16.1.0 surfaced **eight concrete gotchas** that directly shape `#121`, `#122`, and `#123`:

1. **No `Ghost` functions on protected types, and no internal calls in `Contract_Cases` guards.** GNAT/SPARK rejects `function Model ... with Ghost` inside a `protected type` (`aspect "Ghost" cannot apply to a protected type`) and rejects calling a protected function inside a protected operation's `Contract_Cases` guard (`internal call cannot appear in case guard in a contract case`).
2. **Calling any subprogram whose contract touches `SPARK.Containers.Functional.*` inside a protected operation fails flow analysis as `potentially blocking`!** In `AdaCore/spark2014` [`src/flow/flow_generated_globals-partial.adb`](https://github.com/AdaCore/spark2014/blob/master/src/flow/flow_generated_globals-partial.adb) (lines 832–846), every non-predefined subprogram with a `SPARK_Mode => Off` body (which includes all `SPARK.Containers.Functional.Vectors` and `Infinite_Sequences` bodies) unconditionally gets `Contr.Nonblocking := False`, and calls inside contracts are folded into `Direct_Calls`. **Clean solution:** split the generic queue into a pure SPARK `Buffer` ADT (whose `Try_Send` / `Try_Receive` have pure SPARK FIFO `Contract_Cases` via `Length` and `Element_At`, so `Nonblocking = True`!), a thin Jorvik `protected type Queue` delegating to `Buffer`, and `Ghost => SPARKlib_Full` correspondence procedures (`Model`, `Prove_Try_Send_FIFO`, `Prove_Try_Receive_FIFO`) proving exact equivalence to `SPARK.Containers.Functional.Vectors`.
3. **Ceiling priority on a generic `protected type` must be a generic formal constant, NOT a discriminant.** `protected type Queue (Ceiling : System.Priority) with Priority => Ceiling` fails GNATprove's ceiling-priority check (`ceiling priority protocol might not be respected ... provers reached time limit`) when called from a task in another unit, whereas `Ceiling : System.Priority` as a generic formal constant (`protected type Queue with Priority => Ceiling`) proves immediately.
4. **`SPARKlib_Full` ghost assertion-level mismatch under `-gnata`.** SPARKlib 16.1.0 marks `Equal_Prefix` and `Range_Shifted` as `Ghost => SPARKlib_Full` (unqualified assertion level declared in `spark.ads`, always `Ignore` at runtime). Any user ghost subprogram calling them must also carry `Ghost => SPARKlib_Full` (not plain `Ghost` and not `SPARK.SPARKlib_Full`) so builds with `-gnata` compile and link cleanly.
5. **GNATprove's hardcoded `Ada.Real_Time` Why3 model (`ada__model.mlw`) has no upper bound on `Time_Last` or `Time_Span_Last`, and `Clock` is an uncontracted `Volatile_Function`.**
   - Because `ada__model.mlw` only axiomatizes `time_first <= 0`, `time_last >= 2**63 - 1`, and `span_last >= 2**63 - 1` (without `time_last <= span_last`), `Now - Start` **cannot** be proved overflow-free from `Now >= Start` alone — it requires bounding the difference against a concrete `Max_Span` (e.g. `Seconds (Max_Run_Seconds)`).
   - `Next + POLL` proves cleanly without `Annotate` or `Assume` via an explicit `if Next <= Time_Last - Poll_Span then Next := Next + Poll_Span; delay until Next; else delay 0.002; end if;` **inline inside the task body** (moving `delay until Next` into a separate helper procedure triggers `"statement has no effect"` / `"unused assignment"` flow warnings under `--warnings=error` because `Ada.Real_Time.Clock_Time` has `Effective_Reads => False`).
6. **External protected function calls are volatile in SPARK, and `null;` barrier entries warn under `--warnings=error`.**
   - Calling `Coordinator.Stop_Requested` inside `exit when Coordinator.Stop_Requested;` is rejected (`call to a volatile function in interfering context`); assign to a local variable first (`Stopped := Coordinator.Stop_Requested; exit when Stopped;`).
   - Empty wait entries (`entry Wait_Start when Started is begin null; end;`) trigger `warning: statement has no effect` (which fails `--warnings=error`). Giving each barrier entry a genuine `out` parameter (`Wait_Start (Start_Time : out Ada.Real_Time.Time)` and `Wait_All_Stopped (Count : out Ack_Range) with Post => Count = Task_Count`) eliminates the warning with zero pragmas.
7. **`aunit=26.0.0` defaults to `auto_gpr_with = true` and does NOT set `Externally_Built` for GNATprove.** Because `ada/alire.toml` holds `aunit = "=26.0.0"` in the same crate, `config/bridge_config.gpr` will auto-with `aunit.gpr` unless `[configuration] auto_gpr_with = false` is set in `ada/alire.toml`.
8. **`gnatprove -P bridge.gpr` silently skips units not `with`ed by `Main` unless `-U` is passed.** In `gnatprove_build.adb` lines 342–356, when `for Main use ("bridge_main.adb");` is present, GNATprove analyzes only `Main`'s transitive `with`-closure. Passing `"-U", "--no-subprojects"` in `bridge.gpr`'s `package Prove` guarantees 100% of `ada/src/` units (including early-ticket or unit-test-only units) are proved while never analyzing withed subprojects (`sparklib`, `aunit`).

---

## 1. Generic Jorvik Protected Bounded Queue with SPARKlib Functional Sequence

### 1.1 `SPARK.Containers.Functional.Vectors` vs `SPARK.Containers.Functional.Infinite_Sequences`

Primary sources inspected directly in SPARKlib 16.1.0 (`sparklib_16.1.0_6d13c714/src/full/`):
- [`spark-containers-functional-vectors.ads`](https://github.com/AdaCore/SPARKlib/blob/6d13c7145fa5e4cac6eb6d1ffe78f9a2bccbed7f/src/full/spark-containers-functional-vectors.ads) (lines 14–607)
- [`spark-containers-functional-infinite_sequences.ads`](https://github.com/AdaCore/SPARKlib/blob/6d13c7145fa5e4cac6eb6d1ffe78f9a2bccbed7f/src/full/spark-containers-functional-infinite_sequences.ads) (lines 15–571)
- [`spark.ads`](https://github.com/AdaCore/SPARKlib/blob/6d13c7145fa5e4cac6eb6d1ffe78f9a2bccbed7f/src/full/spark.ads) (lines 7–19)
- [SPARK User's Guide §5.11.1–5.11.3 ("SPARK Libraries" / "Functional Containers")](https://docs.adacore.com/spark2014-docs/html/ug/en/source/spark_libraries.html)

| Dimension | `SPARK.Containers.Functional.Vectors` | `SPARK.Containers.Functional.Infinite_Sequences` |
|---|---|---|
| Generic formals | `Index_Type is range <>;` + `Element_Type (<>) is private;` (requires room for `Index_Type'Pred (Index_Type'First)` in `Index_Type'Base`, lines 15–17, 67–72) | `Element_Type (<>) is private;` only (line 16) |
| Index / `Last` / `Get` types | Native machine integer `Extended_Index` (`0 .. Capacity` when `Index_Type` is `1 .. Capacity`, lines 118–130) | `Big_Natural` / `Big_Integer` (`SPARK.Big_Integers`, lines 103–124) |
| `Length` return type | `Big_Natural` (with built-in `Big` / `Of_Big` renamings, lines 74–79, 132–139) | `Big_Natural` (no built-in `Signed_Conversions` for `Count_Type`; user must instantiate `Signed_Conversions`) |
| `Add (Container, New_Item)` | `Pre => (SPARKlib_Defensive => Last (Container) < Index_Type'Last)` — **encodes capacity bound statically** (lines 287–297) | Unbounded `Add` (no capacity `Pre`, lines 269–278) |
| `Remove (Container, 1)` | `Range_Shifted (Left => Remove'Result, Right => Container, Fst => 1, Lst => Last (Remove'Result), Offset => 1)` (lines 333–356) | Same `Range_Shifted` over `Big_Integer` (lines 311–333) |
| Equivalence parameter checks | `Eq_Checks` / `Eq_Elements_Checks` (`spark-containers-parameter_checks.ads`, lines 378–401); proves automatically for record/enum types with predefined `"="` | Identical `Eq_Checks` / `Eq_Elements_Checks` (lines 354–377) |
| Ghost assertion levels | `Equal_Prefix`, `Range_Shifted`, `Element_Logic_Equal` have `Ghost => SPARKlib_Full` (lines 435–563) | Same `Ghost => SPARKlib_Full` (lines 411–528) |
| Body `SPARK_Mode` | `package body ... with SPARK_Mode => Off` (`spark-containers-functional-vectors.adb:12`) | `package body ... with SPARK_Mode => Off` (`spark-containers-functional-infinite_sequences.adb:10`) |

**Recommendation: use `SPARK.Containers.Functional.Vectors`** instantiated with `Index_Type => Index_Type` (`subtype Index_Type is Positive range 1 .. Capacity;` — `Positive'Base` is `Integer`, which has room for `0 = Index_Type'Pred (1)`).
- Every bounded queue has a statically known `Capacity : Positive`. `Vectors` eliminates `Big (K)` conversions in every `Get (S, K)` quantifier, ships `Big` / `Of_Big` for `Extended_Index` out of the box, and mirrors SPARKlib's own `SPARK.Containers.Formal.Vectors` (`spark-containers-formal-vectors.ads:144-155`) and GNATprove's own `adacore_u/Functional_Correctness/ring_buffer.ads`.
- Both `Vectors` and `Infinite_Sequences` proved 100% at `--level=2` in our empirical check; `Vectors` is terser and avoids boilerplate `Signed_Conversions`.

### 1.2 Restrictions in GNATprove 16.2.0 on Protected Types, Ghost Functions, `Part_Of`, `Priority`, and `SPARKlib`

Every restriction below was verified against the SPARK LRM and directly on GNAT 16.1.0 / GNATprove 16.2.0:

1. **No `Ghost` subprograms inside a `protected type`:**
   - Declaring `function Model return Model_Seq.Sequence with Ghost;` inside `protected type Queue` fails compilation and analysis:
     `error: aspect "Ghost" cannot apply to a protected type` (SPARK LRM §6.9).
2. **No internal protected function calls in `Contract_Cases` guards:**
   - Referencing a protected function in a protected operation's `Contract_Cases` guard fails:
     `error: internal call cannot appear in case guard in a contract case`.
3. **Potentially blocking flow-analysis check on `SPARK_Mode => Off` SPARKlib bodies (critical!):**
   - SPARK LRM §9 ("Verification Rules", [tasks-and-synchronization.html](https://docs.adacore.com/spark2014-docs/html/lrm/tasks-and-synchronization.html)) enforces Ada RM 9.5.1(8) (no potentially blocking calls inside protected actions) via conservative flow analysis.
   - In `AdaCore/spark2014` [`src/flow/flow_generated_globals-partial.adb`](https://github.com/AdaCore/spark2014/blob/master/src/flow/flow_generated_globals-partial.adb) (lines 517–521, 832–846) and [`src/flow/flow-analysis.adb`](https://github.com/AdaCore/spark2014/blob/master/src/flow/flow-analysis.adb) (lines 5411–5447):
     - Every subprogram in a non-predefined unit whose body is `SPARK_Mode => Off` receives `Contr.Nonblocking := False`.
     - Calls made inside a subprogram's `Pre`, `Post`, or `Contract_Cases` are included in `Contr.Direct_Calls` — even when tagged with `SPARKlib_Full`.
     - Because `SPARK.Containers.Functional.Vectors` and `Infinite_Sequences` have `SPARK_Mode => Off` bodies (and `sparklib_16.1.0` ships no `gnatprove/*.ali` summaries), calling *any* subprogram whose contract references `Model_Seq` from inside a protected operation emits:
       `high: call to potentially blocking subprogram "...model_seq..." in protected operation "..."`.
4. **Full default initialization of protected types and generic elements:**
   - SPARK LRM §9 ("Legality Rules", [tasks-and-synchronization.html](https://docs.adacore.com/spark2014-docs/html/lrm/tasks-and-synchronization.html)): *"A protected type shall define full default initialization."*
   - For a generic `type Element_Type is private;`, pass a formal `Default_Element : Element_Type;` and initialize `Buf : Element_Array := [others => Default_Element];`. Note: under GNAT 16.1.0 with `-gnat2022 -gnatwa -gnatwe`, `(others => Default_Element)` triggers `warning: array aggregate using () is an obsolescent syntax, use [] instead [-gnatwj]` (an error under `-gnatwe`); always use Ada 2022 bracket syntax `[others => Default_Element]`.
5. **`Part_Of` and `Refined_State`:**
   - SPARK LRM §9 ("Legality Rules"): `Part_Of => P` is permitted **only** when `P` is a `single_protected_declaration` (anonymous protected object) or `single_task_declaration` — never for a `protected type`. For a generic `protected type Queue`, the state (`Inner : Buffer`) belongs in the `private` part of the `protected type`.
   - When a package hides a `Queue` instance behind `Abstract_State => (Queue_State with Synchronous)` + `Refined_State => (Queue_State => Q)`, SPARK LRM §9 requires every constituent of a `Synchronous` abstract state to be a synchronized object (`Queue` is a protected object, hence synchronized), and `Initializes => Queue_State` holds automatically via full default initialization.
6. **Ceiling `Priority` must be a generic formal constant (not a discriminant):**
   - SPARK LRM §9 ("Verification Rules"): GNATprove emits a ceiling-priority VC (`caller_priority <= called_protected_ceiling`, Ada RM D.3(13)) for every `(task | protected) -> protected` call edge found by flow analysis.
   - Empirically verified on GNATprove 16.2.0:
     - `generic ... Ceiling : System.Priority; ... protected type Queue with Priority => Ceiling` → ceiling VC **proves immediately**.
     - `protected type Queue (Ceiling : System.Priority) with Priority => Ceiling` → ceiling VC **fails (`provers reached time limit`)** when called by a task in another package because the discriminant value of the concrete object is not propagated into the task's ceiling VC.
7. **Assertion-level compatibility (`Ghost => SPARKlib_Full`) under `-gnata`:**
   - `spark.ads` lines 8–13 declare `pragma Assertion_Level (SPARKlib_Full, Depends => [SPARKlib_Logic, Static]);`.
   - `Equal_Prefix` and `Range_Shifted` in `SPARK.Containers.Functional.Vectors` have `Ghost => SPARKlib_Full` (`Ignore` at runtime). Calling them from a plain `Ghost` procedure fails compilation under `-gnata` (`incompatible ghost policies in effect`). Annotating the correspondence helpers with unqualified `Ghost => SPARKlib_Full` (not `SPARK.SPARKlib_Full`, which fails `expression of aspect "Ghost" must be static`) makes both default and `-gnata` builds compile, link, run, and prove cleanly.
8. **Circular buffer vs shifted array:**
   - **Circular buffer (`Buf`, `Head`, `Count`) is strictly preferred.** With a 3-line `Ghost` index helper `Slot (Head, Offset)` and `Element_At (B, Pos) := B.Buf (Slot (B.Head, Pos))`, both `Try_Send` and `Try_Receive` are O(1), contain **zero loops** (so zero executable loop invariants), and prove 100% at `--level=2` in < 2 s. Only the ghost `Model` function contains a single 6-line loop with two trivial `Loop_Invariant`s. A shifted array makes `Try_Receive` O(`Capacity`) and adds an executable loop + shift invariant with no proof advantage.

### 1.3 Verified Idiom: Two-Layer Generic Bounded Queue (100% Proved at `--level=2`)

The architecture splits into two layers inside one generic package:
1. **Pure SPARK `Buffer` ADT** (`Length`, ghost `Element_At`, `Try_Send`, `Try_Receive`) with full gold FIFO + bounded-capacity `Contract_Cases` expressed in pure `SPARK_Mode => On` terms (`Nonblocking = True`).
2. **SPARKlib Functional Model + Correspondence Proofs** (`Model_Seq : SPARK.Containers.Functional.Vectors`, `Model`, `Prove_Try_Send_FIFO`, `Prove_Try_Receive_FIFO`, all `Ghost => SPARKlib_Full`) proving that `Buffer`'s operations match `Model_Seq.Equal_Prefix` / `Model_Seq.Range_Shifted` / `Model_Seq.Length <= Big (Capacity)`.
3. **Thin Jorvik `protected type Queue with Priority => Ceiling`** holding `Inner : Buffer` and delegating directly to `Buffer.Try_Send`, `Buffer.Try_Receive`, and `Buffer.Length` — zero potentially-blocking calls, zero `Annotate`.

```ada
pragma Ada_2022;
with System;
with SPARK.Big_Integers; use SPARK.Big_Integers;
with SPARK.Containers.Functional.Vectors;

generic
   type Element_Type is private;
   Default_Element : Element_Type;
   Capacity        : Positive;
   Ceiling         : System.Priority;
package Bounded_Queue with SPARK_Mode is

   pragma Unevaluated_Use_Of_Old (Allow);

   subtype Index_Type is Positive range 1 .. Capacity;
   subtype Count_Type is Natural range 0 .. Capacity;

   type Buffer is private with
     Default_Initial_Condition => Length (Buffer) = 0;

   function Length (B : Buffer) return Count_Type with Global => null;

   function Element_At (B : Buffer; Pos : Index_Type) return Element_Type with
     Ghost, Global => null, Pre => Pos <= Length (B);

   procedure Try_Send (B : in out Buffer; Item : Element_Type; Sent : out Boolean) with
     Global => null,
     Contract_Cases =>
       (Length (B) < Capacity =>
          Sent
          and then Length (B) = Length (B)'Old + 1
          and then Element_At (B, Length (B)) = Item
          and then (for all K in 1 .. Length (B)'Old =>
                      Element_At (B, K) = Element_At (B'Old, K)),
        others =>
          not Sent
          and then Length (B) = Length (B)'Old
          and then (for all K in 1 .. Length (B) =>
                      Element_At (B, K) = Element_At (B'Old, K)));

   procedure Try_Receive
     (B : in out Buffer; Item : out Element_Type; Received : out Boolean)
   with
     Global => null,
     Contract_Cases =>
       (Length (B) > 0 =>
          Received
          and then Item = Element_At (B'Old, 1)
          and then Length (B) = Length (B)'Old - 1
          and then (for all K in 1 .. Length (B) =>
                      Element_At (B, K) = Element_At (B'Old, K + 1)),
        others =>
          not Received
          and then Item = Default_Element
          and then Length (B) = 0);

   --  SPARKlib functional sequence model & FIFO proofs (never called from protected ops)
   package Model_Seq is new SPARK.Containers.Functional.Vectors
     (Index_Type   => Index_Type,
      Element_Type => Element_Type);
   use type Model_Seq.Sequence;

   function Model (B : Buffer) return Model_Seq.Sequence with
     Ghost => SPARKlib_Full, Global => null,
     Post  =>
       Model_Seq.Last (Model'Result) = Length (B)
       and then Model_Seq.Length (Model'Result) = Model_Seq.Big (Length (B))
       and then Model_Seq.Length (Model'Result) <= Model_Seq.Big (Capacity)
       and then (for all K in 1 .. Length (B) =>
                   Model_Seq.Get (Model'Result, K) = Element_At (B, K));

   procedure Prove_Try_Send_FIFO
     (B : in out Buffer; Item : Element_Type; Sent : out Boolean)
   with
     Ghost => SPARKlib_Full, Global => null,
     Contract_Cases =>
       (Model_Seq.Length (Model (B)) < Model_Seq.Big (Capacity) =>
          Sent
          and then Model_Seq.Length (Model (B)) = Model_Seq.Length (Model (B)'Old) + 1
          and then Model_Seq.Get (Model (B), Model_Seq.Last (Model (B))) = Item
          and then Model_Seq.Equal_Prefix (Model (B)'Old, Model (B)),
        others =>
          not Sent and then Model (B) = Model (B)'Old);

   procedure Prove_Try_Receive_FIFO
     (B : in out Buffer; Item : out Element_Type; Received : out Boolean)
   with
     Ghost => SPARKlib_Full, Global => null,
     Contract_Cases =>
       (Model_Seq.Length (Model (B)) > 0 =>
          Received
          and then Item = Model_Seq.Get (Model (B)'Old, 1)
          and then Model_Seq.Length (Model (B)) = Model_Seq.Length (Model (B)'Old) - 1
          and then Model_Seq.Range_Shifted
            (Left => Model (B), Right => Model (B)'Old,
             Fst => 1, Lst => Model_Seq.Last (Model (B)), Offset => 1),
        others =>
          not Received and then Item = Default_Element and then Model (B) = Model (B)'Old);

   protected type Queue with Priority => Ceiling is
      procedure Try_Send (Item : Element_Type; Sent : out Boolean);
      procedure Try_Receive (Item : out Element_Type; Received : out Boolean);
      function Length return Count_Type;
   private
      Inner : Buffer;
   end Queue;

private
   type Element_Array is array (Index_Type) of Element_Type;
   type Buffer is record
      Buf   : Element_Array := [others => Default_Element];
      Head  : Index_Type    := 1;
      Count : Count_Type    := 0;
   end record;

   function Slot (Head : Index_Type; Offset : Index_Type) return Index_Type is
     (if Offset <= Capacity - Head + 1
      then Head + Offset - 1
      else Offset - (Capacity - Head + 1))
   with Ghost;

   function Length (B : Buffer) return Count_Type is (B.Count);
   function Element_At (B : Buffer; Pos : Index_Type) return Element_Type is
     (B.Buf (Slot (B.Head, Pos)));
end Bounded_Queue;
```

In the body, `Model` builds `S` in a single `for I in 1 .. B.Count` loop (`S := Model_Seq.Add (S, Element_At (B, I))`), `Prove_Try_Send_FIFO` / `Prove_Try_Receive_FIFO` simply call `Try_Send` / `Try_Receive`, and `protected body Queue` delegates to `Try_Send (Inner, ...)` / `Try_Receive (Inner, ...)` / `Length (Inner)`. Every VC proves at `--level=2` with zero `Annotate`.

---

## 2. `Ada.Real_Time` Without `pragma Annotate (GNATprove, ...)`

### 2.1 Primary-Source Specs & GNATprove 16.2.0's Hardcoded Why3 Model

Primary sources inspected directly:
- GNAT 16.1.0 `adainclude/a-reatim.ads` (identical to GNATprove 16.2.0's bundled `adainclude/a-reatim.ads`, lines 46–193) and `a-reatim.adb` (lines 46–387)
- GNATprove 16.2.0 `share/spark/theories/ada__model.mlw` (`module Real_time__model`, lines 937–1064) and `_gnatprove_standard.mlw` (`module Int_Division`, lines 273–288)
- `AdaCore/spark2014` [`src/why/why-gen-hardcoded.adb`](https://github.com/AdaCore/spark2014/blob/master/src/why/why-gen-hardcoded.adb) (lines 66–340, 421–440, 1450–1665, 2058–2100)
- [Ada 2022 RM D.8 ("Monotonic Time")](https://www.adaic.org/resources/add_content/standards/22rm/html/RM-D-8.html) paragraphs 25–33
- [SPARK LRM §9 ("Tasks and Synchronization")](https://docs.adacore.com/spark2014-docs/html/lrm/tasks-and-synchronization.html)

Key facts from these primary sources:
1. **`a-reatim.ads` carries `SPARK_Mode` and `Global` only — semantics are hardcoded in `gnat2why`:**
   - `package Ada.Real_Time` declares `Abstract_State => (Clock_Time with Synchronous)`, `Initializes => Clock_Time`, `Always_Terminates` (`a-reatim.ads:46-50`). Per SPARK LRM §9, `Clock_Time` has `Async_Readers => True, Async_Writers => True, Effective_Reads => False, Effective_Writes => False`.
   - `Time_Unit : constant := 10#1.0#E-9;` (1 ns), `Time` and `Time_Span` are privately `new Duration` (64-bit signed nanosecond count, `a-reatim.ads:53-60, 157-176`).
   - `Clock` is `Volatile_Function, Global => Clock_Time` with **no postcondition** (`a-reatim.ads:69-71`) — GNATprove knows nothing about `Clock`'s value except `in_range_time` and does **not** assume monotonicity between two `Clock` calls.
   - Arithmetic/conversion functions (`"+"`, `"-"`, `"*"`, `"/"`, `Nanoseconds`, `Microseconds`, `Milliseconds`, `Seconds`, `Minutes`, `To_Duration`, `To_Time_Span`, `Split`, `Time_Of`) have only `Global => null` in `a-reatim.ads`; GNATprove hardcodes their mathematical semantics in `why-gen-hardcoded.adb` + `ada__model.mlw`:
     - **`Time_First` / `Time_Last` / `Time_Span_First` / `Time_Span_Last`** (`ada__model.mlw:1030-1059`):
       - `time_first <= 0`
       - `time_last >= 2**63 - 1` (`0x8000000000000000 - 1` ns ≈ 292.47 years)
       - `span_first <= -(2**63 - 1)`
       - `span_last >= 2**63 - 1`
       - **Important:** there is **no** axiom equating `time_last` and `span_last` (nor `time_last <= span_last`).
     - **`Nanoseconds` / `Microseconds` / `Milliseconds` / `Seconds` / `Minutes`** (`why-gen-hardcoded.adb:1467-1501`, `ada__model.mlw:954-968`): translated via `of_int x n d` (exact integer scaling when `Time_Unit = 10**-9`, e.g. `Microseconds (1) = 1_000`, `Milliseconds (1) = 1_000_000`, `Seconds (1) = 1_000_000_000`).
     - **`"+"`, `"-"`, `"*"`, `"/"`** (`why-gen-hardcoded.adb:1592-1665`, RM D.8(27)): exact integer arithmetic on the underlying nanosecond ticks, with explicit `VC_Range_Check` (`in_range_time` / `in_range_span` / `Integer`) and `VC_Division_Check`. Crucially, **`Time_Span / Time_Span -> Integer` uses `M_Int_Div.Div` (`ComputerDivision.div`, `_gnatprove_standard.mlw:278-283`) — exact integer division truncating toward zero** (matching `a-reatim.adb:122-135`, which converts `Duration` to signed 64-bit integer and divides with Ada integer `/`).
     - **`To_Duration`** (`ada__model.mlw:976-990`): rounds away from zero on ties, and Ada fixed-point-to-integer conversion (RM 4.6(33)) rounds away from zero rather than truncating toward zero — **do NOT use `To_Duration` + integer conversion for `bridge_ms`**, as `TEST.md` section 3.4 explicitly forbids rounding to nearest!

### 2.2 Clean Provable Idiom for `Next + POLL` Overflow Checks

GNATprove's own `stopwatch/timer.adb` line 67 used `pragma Assume (Release_Time <= Time_Of (315360000, Time_Span_Zero));` to discharge `Release_Time + Period`. Under ADR-0014, we want **neither `pragma Annotate` nor `pragma Assume`**.

Because `Time_Last >= 2**63 - 1` ns and `Poll_Span = Milliseconds (2) = 2_000_000` ns, `Time_Last - Poll_Span` is statically provably in `[time_first, time_last]`, and an explicit guard discharges `Next + Poll_Span` unconditionally:

```ada
--  Inline inside the controller / hardware task loop:
if Next <= Ada.Real_Time.Time_Last - Poll_Span then
   Next := Next + Poll_Span;
   delay until Next;
else
   delay 0.002;  --  Jorvik allows relative delay (RM D.13(6.2/5))
end if;
```

**Verified caveats:**
1. **Keep the `delay until` step inline inside the task body** (not extracted to a separate helper procedure `Advance_And_Wait (Next : in out Time)`). Because `Ada.Real_Time.Clock_Time` has `Effective_Reads => False` (SPARK LRM §9), an out-of-line helper with `Global => (Input => Clock_Time)` has no data-flow outputs, causing GNATprove flow analysis to emit `warning: statement has no effect` and `warning: "Next" is set by "Advance_And_Wait" but not used after the call`, which fail `--warnings=error`. Written inline in the task loop, GNATprove 16.2.0 emits **zero warnings** and proves `Next + Poll_Span` overflow-free at `--level=2`.
2. Relative `delay 0.002;` is legal under Jorvik (`No_Relative_Delay` is in Ravenscar, RM D.13(6/4), but **removed** in Jorvik, RM D.13(6.2/5)) and avoids sleeping until `Time_Last` if `Clock` were ever near `Time_Last`.
3. Every `Clock` read must be assigned to a constant/variable before passing to an expression (`Now : constant Time := Clock;`), because `Clock` is a `Volatile_Function` (SPARK LRM §7.1.3(10)).

### 2.3 Clean Provable Idiom for `Now - Start` and `bridge_ms = elapsed_fine * speed / fine_per_ms`

Per `TEST.md` section 3.4:
- `speed` must divide `1000` (`speed = 10` reference, `<= 20` CI bound).
- `RunContext` records raw monotonic readings with `fine_per_ms` units per millisecond and **at least 1 µs precision**.
- The test driver computes `bridge_ms = elapsed_fine * speed / fine_per_ms`, **multiplying before integer division truncating toward zero** (never rounding to nearest, never truncating to real ms before multiplying).

Two subtle GNATprove proof traps must be handled cleanly:
1. **`Now - Start` overflow in `ada__model.mlw`:** Because `Clock` has no monotonicity postcondition and `ada__model.mlw` does not assert `time_last <= span_last`, `Now - Start` fails a range check even when `Now >= Start` unless bounded by a concrete `Max_Span` (e.g. `Seconds (Max_Long_Seconds)` where `Max_Long_Seconds = 86_400 * 365`, 1 year of real time = `3.1536e16` ns `<< 2**63 - 1 <= span_last`).
2. **32-bit `Integer` overflow in `Time_Span / Microseconds (1)`:** `Ada.Real_Time."/" (Left, Right : Time_Span) return Integer` (`a-reatim.ads:101`) returns 32-bit `Integer`, so `Span / Microseconds (1)` overflows after `2_147_483_647 µs` (≈ 35.79 min).
   - **Short-bound option (`Span_To_Us`):** Cap `Max_Run_Seconds := 1_800` (30 min real time = 5 hours bridge time at `speed = 10`, well above `RUN_LIMIT = 300_000 ms`). Then `Long_Long_Integer (Span / Microseconds (1))` proves in one line with `Post => Span_To_Us'Result = Long_Long_Integer (Span / Microseconds (1))`.
   - **Long-bound option (`Span_To_Us_Long` — recommended):** Decompose `Whole_Sec := Span / Seconds (1)` (fits in `Natural` up to 68 years) and `Rem_Us := (Span - Seconds (Whole_Sec)) / Microseconds (1)` (provably in `0 .. 999_999`), returning `Long_Long_Integer (Whole_Sec) * 1_000_000 + Long_Long_Integer (Rem_Us)`. Both divisions use Ada integer division truncating toward zero (RM D.8(27)) and `Long_Long_Integer` (64-bit) holds `Fine * Long_Long_Integer (Speed)` without overflow for any `Speed in Speed_Factor` (`<= 1_000`) and any run up to 1 year (`3.15e13 * 1_000 = 3.15e16 << 9.22e18`).

Verified 100% proved at `--level=2` with zero `Annotate` and zero `Assume`:

```ada
pragma Ada_2022;
with Ada.Real_Time; use Ada.Real_Time;

package Timing_Idioms with SPARK_Mode is

   subtype Speed_Factor is Positive range 1 .. 1_000
     with Static_Predicate =>
       Speed_Factor in 1 | 2 | 4 | 5 | 8 | 10 | 20 | 25 | 40 | 50
                       | 100 | 125 | 200 | 250 | 500 | 1_000;

   Fine_Per_Ms      : constant := 1_000;          --  1 us units
   Max_Run_Seconds  : constant := 86_400 * 365;   --  1 year real time

   subtype Elapsed_Us is Long_Long_Integer
     range 0 .. Long_Long_Integer (Max_Run_Seconds) * 1_000_000;

   function Safe_Elapsed (Start, Now : Time) return Time_Span with
     Global => null,
     Post   => Safe_Elapsed'Result >= Time_Span_Zero
               and then Safe_Elapsed'Result <= Seconds (Max_Run_Seconds);

   function Span_To_Us (Span : Time_Span) return Elapsed_Us with
     Global => null,
     Pre    => Span >= Time_Span_Zero
               and then Span <= Seconds (Max_Run_Seconds),
     Post   =>
       Span_To_Us'Result
         = Long_Long_Integer (Span / Seconds (1)) * 1_000_000
           + Long_Long_Integer ((Span - Seconds (Span / Seconds (1))) / Microseconds (1));

   function To_Bridge_Ms
     (Fine  : Elapsed_Us;
      Speed : Speed_Factor) return Long_Long_Integer
   with
     Global => null,
     Post   =>
       To_Bridge_Ms'Result >= 0
       and then To_Bridge_Ms'Result = (Fine * Long_Long_Integer (Speed)) / Fine_Per_Ms;

end Timing_Idioms;
```

```ada
--  Body of Safe_Elapsed (overflow-free for ANY Start, Now in Time):
function Safe_Elapsed (Start, Now : Time) return Time_Span is
   Max_Span : constant Time_Span := Seconds (Max_Run_Seconds);
begin
   if Now <= Start then
      return Time_Span_Zero;
   elsif Start <= Time_Last - Max_Span then
      if Now <= Start + Max_Span then
         return Now - Start;
      else
         return Max_Span;
      end if;
   else
      --  Start > Time_Last - Max_Span and Start < Now <= Time_Last => Now - Start < Max_Span
      return Now - Start;
   end if;
end Safe_Elapsed;
```

---

## 3. Jorvik Sequential Elaboration, Barriers, and `OS_Exit`

### 3.1 `pragma Profile (Jorvik)` + `pragma Partition_Elaboration_Policy (Sequential)`

Primary sources:
- [Ada 2022 RM D.13 ("The Ravenscar and Jorvik Profiles")](https://www.adaic.org/resources/add_content/standards/22rm/html/RM-D-13.html) paragraphs 6.1/5–6.2/5, 10/5–13/5
- [Ada 2022 RM H.6 ("Pragma Partition_Elaboration_Policy")](https://www.adaic.org/resources/add_content/standards/22rm/html/RM-H-6.html) paragraphs 5/2–14/2
- [SPARK User's Guide §5.10 ("Concurrency and Ravenscar Profile")](https://docs.adacore.com/spark2014-docs/html/ug/en/source/concurrency.html) and [SPARK LRM §9 ("Tasks and Synchronization")](https://docs.adacore.com/spark2014-docs/html/lrm/tasks-and-synchronization.html)

Exact semantics and SPARK requirements:
1. **Configuration pragmas in `gnat.adc`** (required by SPARK LRM §9 for any SPARK unit containing tasks or protected objects):
   ```ada
   pragma Profile (Jorvik);
   pragma Partition_Elaboration_Policy (Sequential);
   ```
2. **What Jorvik enforces (RM D.13(6.2/5)):**
   - `Task_Dispatching_Policy (FIFO_Within_Priorities)`, `Locking_Policy (Ceiling_Locking)`, `Detect_Blocking`.
   - `No_Task_Hierarchy`, `No_Task_Termination`, `No_Task_Allocators`, `No_Local_Protected_Objects`, `No_Protected_Type_Allocators`, `No_Select_Statements`, `No_Requeue_Statements`, `No_Abort_Statements`, `No_Dynamic_Priorities`, `No_Dynamic_Attachment`, `No_Dynamic_CPU_Assignment`, `Max_Task_Entries => 0`, **`Pure_Barriers`**.
   - **What Jorvik relaxes compared to Ravenscar (RM D.13(6/4 vs 6.2/5, 10/5)):**
     - Removes `Max_Protected_Entries => 1` (multiple entries per protected object allowed).
     - Removes `Max_Entry_Queue_Length => 1` (multiple tasks may queue simultaneously on one entry — e.g., all 6 bridge tasks waiting on `Wait_Start`!).
     - Replaces `Simple_Barriers` with `Pure_Barriers`.
     - Removes `No_Relative_Delay` (allows `delay 1.0;` for parking stopped tasks and `delay 0.002;` fallback).
     - Removes `No_Implicit_Heap_Allocations` (which also permits `Ada.Text_IO` / `AUnit` under Jorvik!).
3. **What `Partition_Elaboration_Policy (Sequential)` guarantees (RM H.6(8/2–12/2)):**
   - Step 1: All library units are elaborated completely; task activation is deferred (no data races during elaboration, and `No_Task_Hierarchy` is satisfied by Jorvik, RM H.6(6/3)).
   - Step 2: Interrupt handlers (if any) are attached by the environment task.
   - Step 3: The environment task suspends while all library-level tasks are activated (elaborating their declarative parts and beginning execution of their bodies).
   - Step 4: The environment task executes the main subprogram concurrently with the already-running library-level tasks.
   - **Consequence for `Bridge.Start` (#121):** Because all 6 library-level tasks (`Road`, `River`, `Span`, `Hw_Road`, `Hw_River`, `Hw_Span`) begin executing *before* `Bridge_Main` runs `Bridge.Start`, each task must immediately block on a start gate (`Coordinator.Wait_Start`) until `Bridge.Start` configures the times/hardware settings and opens the gate.
4. **Nontermination requirement (RM D.7(15.1/2), SPARK LRM §9):**
   - *"The end of a task body shall not be reachable."* After calling `Coordinator.Acknowledge_Stop`, each worker task parks in an infinite `loop delay 1.0; end loop;` until the main task terminates the process through `OS_Exit`.

### 3.2 Pure Protected Entry Barriers & Multi-Caller Queues in SPARK/Jorvik

Primary sources:
- [Ada 2022 RM D.7 ("Tasking Restrictions")](https://www.adaic.org/resources/add_content/standards/22rm/html/RM-D-7.html) paragraphs 1.1/5–1.9/5 (`pure-barrier-eligible`), 10.11/5 (`Pure_Barriers`), 19.1/2 (`Max_Entry_Queue_Length`)
- [SPARK LRM §9 ("Tasks and Synchronization")](https://docs.adacore.com/spark2014-docs/html/lrm/tasks-and-synchronization.html)

Under `Pure_Barriers`, a barrier Boolean expression is legal iff it is **pure-barrier-eligible** (RM D.7(1.1/5–1.9/5)):
- a static expression (`6`, `Task_Count`, `True`);
- a name statically naming a scalar subcomponent of the immediately enclosing protected unit (`Started`, `Count`, `Ack_Count`);
- an entry `'Count` attribute of the immediately enclosing unit (`Wait_Start'Count`; note SPARK LRM §9 treats `'Count` as reading `Ada.Task_Identification.Tasking_State`);
- predefined relational operators (`=`, `/=`, `<`, `<=`, `>`, `>=`) and Boolean operators (`and`, `or`, `xor`, `not`), short-circuit forms (`and then`, `or else`), static membership tests, conditional expressions, and parenthesized combinations thereof.
- **Disallowed in `Pure_Barriers`:** arithmetic operators (`+`, `-`), function calls, non-static global constants/variables, and discriminants (a discriminant is not a static expression unless referenced? Avoid discriminants in barriers; use static package constants like `Task_Count : constant := 6;`).

Thus, all three target barriers are 100% legal under Jorvik `Pure_Barriers`:
- `when Started` (scalar Boolean component)
- `when Count > 0` (relational op on scalar component and static `0`)
- `when Ack_Count = Task_Count` (relational op on scalar component and static constant `6`)

**Multiple callers on one entry (6 tasks on `Wait_Start`):**
- SPARK LRM §9 explicitly states: *"The Ravenscar profile includes `Max_Entry_Queue_Length => 1` and `Max_Protected_Entries => 1` restrictions. The Jorvik profile does not, but does allow use of `pragma Max_Queue_Length` to specify the maximum entry queue length for a particular entry."*
- When `Max_Queue_Length` is **not** applied to `Wait_Start`, GNATprove allows arbitrarily many tasks (verified with 6 library-level tasks `W1..W6`) to call `Coordinator.Wait_Start` simultaneously, with **zero** entry-queue-length checks or errors.

**Two verified SPARK flow gotchas on Jorvik protected barriers/functions:**
1. **Avoiding `"statement has no effect"` on wait entries under `--warnings=error`:**
   - `entry Wait_Start when Started is begin null; end;` and `entry Wait_All_Stopped when Ack_Count = Task_Count is begin null; end;` emit `warning: statement has no effect` in GNATprove 16.2.0 (see also GNATprove's own `stopwatch/timer.adb:42-49`, which suppresses it with `pragma Warnings (Off)`).
   - **Cleaner zero-pragma idiom:** Give each wait entry a genuine `out` parameter:
     - `entry Wait_Start (Config : out Run_Config) when Started` (delivers the run's timing/hardware settings + `Start_Time` to each waking task — also solves handing configuration to library-level tasks without unsynchronized globals!).
     - `entry Wait_All_Stopped (Count : out Ack_Range) with Post => Count = Task_Count` (`Count := Ack_Count;`).
     - Verified: **0 warnings** under `--warnings=error` and `Post => Count = Task_Count` proves automatically.
2. **External protected function calls are volatile in SPARK:**
   - `exit when Coordinator.Stop_Requested;` fails with `error: call to a volatile function in interfering context is not allowed in SPARK` (SPARK LRM §7.1.3(10)).
   - Always capture into a local variable first:
     ```ada
     Stopped := Coordinator.Stop_Requested;
     exit when Stopped;
     ```

### 3.3 `No_Return` + `Program_Exit` on the `OS_Exit` Boundary and Main Procedure

Primary sources:
- [SPARK User's Guide §5.2.8 ("Contract for Abrupt Program Termination")](https://docs.adacore.com/spark2014-docs/html/ug/en/source/subprogram_contracts.html#contract-for-abrupt-program-termination-l897) and §5.2.10 ("Contracts for Termination")
- [SPARK LRM §6 ("Subprograms")](https://docs.adacore.com/spark2014-docs/html/lrm/subprograms.html)
- GNATprove 16.2.0 bundled examples: `gnatprove_by_example/ug__abrupt_program_exit/abrupt_program_exit.ads` & `.adb`, `ug__exit_cases_base/exit_cases.ads`
- GNAT 16.1.0 `adainclude/g-os_lib.ads` (renames `System.OS_Lib`) and `s-os_lib.ads:1055-1056` (`procedure OS_Exit (Status : Integer); pragma No_Return (OS_Exit);`)

Exact SPARK UG §5.2.8 rules:
1. By default, SPARK assumes a subprogram **never** exits the whole program abruptly (`Program_Exit => False`). Calling an abrupt-exit procedure from any subprogram without `Program_Exit` fails a proof check.
2. A procedure that always exits abruptly (never returning normally) carries **all three** aspects on its SPARK spec:
   - `No_Return` (Ada RM 6.5.1: subprogram never returns normally)
   - `Always_Terminates` (SPARK UG §5.2.8 explicitly notes: *"Exiting the program abruptly is considered as a valid termination. The `No_Return` aspect states that `Do_Exit` never returns normally - it is compatible with the `Always_Terminates` aspect, as `Do_Exit` always terminates abnormally."*)
   - `Program_Exit => True` (or a stronger Boolean postcondition on ghost exit state if desired)
3. Because `GNAT.OS_Lib.OS_Exit` is not in SPARK (and calls C `exit(status)` without Ada finalization — flush/close `Ada.Text_IO` files before calling it!), wrap it in one of ADR-0014's three `SPARK_Mode => Off` boundary bodies behind a `SPARK_Mode => On` spec:
   ```ada
   --  os_exit_boundary.ads
   pragma Ada_2022;
   package OS_Exit_Boundary with SPARK_Mode is
      procedure Halt (Status : Integer) with
        Global => null,
        No_Return,
        Always_Terminates,
        Program_Exit => True;
   end OS_Exit_Boundary;

   --  os_exit_boundary.adb
   pragma Ada_2022;
   with GNAT.OS_Lib;
   package body OS_Exit_Boundary with SPARK_Mode => Off is
      procedure Halt (Status : Integer) is
      begin
         GNAT.OS_Lib.OS_Exit (Status);
      end Halt;
   end OS_Exit_Boundary;
   ```
4. **Main procedure contract:** Any caller that exits through `OS_Exit_Boundary.Halt` — in particular the bridge executable's main procedure `Bridge_Main` — must also declare `No_Return` and `Program_Exit => True`:
   ```ada
   procedure Bridge_Main with
     SPARK_Mode,
     No_Return,
     Program_Exit => True
   is
   begin
      ...
      OS_Exit_Boundary.Halt (Exit_Code);
   end Bridge_Main;
   ```
   Verified with both `gprbuild` (GNAT 16.1.0) and `gnatprove` (16.2.0): compiles, links, exits cleanly with status 0 even with 6 live parked Jorvik tasks, and proves 100% with zero warnings.
5. **Bonus — SPARK UG §5.10.6 ("Project-wide Tasking Analysis") caution:** GNATprove runs tasking analysis (ceiling checks, data-race checks) on every parameterless library-level subprogram and only over the units `with`ed (directly or indirectly) from it. Having `Bridge_Main` transitively `with` all 6 task packages guarantees complete partition-wide ceiling-priority and data-race analysis.

---

## 4. Scoping `gnatprove` Away from AUnit Tests

Primary sources:
- [SPARK User's Guide §7.1.1, §7.1.5, and Appendix C ("Project Attributes")](https://docs.adacore.com/spark2014-docs/html/ug/en/appendix/project_attributes.html)
- `AdaCore/spark2014` [`src/gnatprove/gnatprove_build.adb`](https://github.com/AdaCore/spark2014/blob/master/src/gnatprove/gnatprove_build.adb) (lines 341–415) and `gnatprove --help` (16.2.0)
- `sparklib_16.1.0_6d13c714/sparklib.gpr` (lines 23–29) and `alire.toml` (lines 21–39)
- `aunit_26.0.0_b882e96a/lib/gnat/aunit.gpr` and `alire.toml` (lines 24–25)
- [`alire-project/alire` `v2.1.1/doc/catalog-format-spec.md`](https://github.com/alire-project/alire/blob/v2.1.1/doc/catalog-format-spec.md) (lines 438–443, 544–545)
- Research report #118 ([`docs/research/ada-linux-ci-alire-gnatprove.md`](ada-linux-ci-alire-gnatprove.md)): `alr gnatprove` aliases `alr exec -P1 -- gnatprove`, requiring `project-files = ["bridge.gpr"]` (single entry) in `ada/alire.toml`.

### 4.1 Four Crucial Project-Scoping Mechanisms (and Two Hidden Traps)

1. **Trap 1 — Alire `auto_gpr_with` pulls `aunit.gpr` into `bridge.gpr` unless disabled:**
   - `aunit=26.0.0` has `auto_gpr_with = true` (`aunit_26.0.0/alire.toml:25`), and unlike `sparklib.gpr` (which sets `for Externally_Built use "True";` when `GPR_TOOL = "gnatprove"`, `sparklib.gpr:23-29`), `aunit.gpr` does **not** mark itself `Externally_Built` for `gnatprove`.
   - **Fix:** Set `[configuration] auto_gpr_with = false` in `ada/alire.toml`. Then:
     - `bridge.gpr` explicitly writes `with "sparklib.gpr";` (never `aunit.gpr` — keeping AUnit out of both the `bridge` binary and `gnatprove`'s project tree!).
     - `tests/tests.gpr` explicitly writes `with "../bridge.gpr";` and `with "aunit.gpr";`. (Empirically verified: GPRbuild cleanly compiles `tests/tests.gpr` even though `../bridge.gpr` declares `for Main use ("bridge_main.adb");` — GPRbuild builds only the root project's `Main`!)
2. **Trap 2 — `Main` in `bridge.gpr` causes `gnatprove` to skip un-`with`ed SPARK units unless `-U` is set:**
   - In `gnatprove_build.adb` lines 342–356, when `Mains` is non-empty and `-U` is not set, `gnatprove` analyzes **only** `Mains` and `Add_Deps (Mains)`. We confirmed empirically that an un-`with`ed SPARK unit in `src/` (`unwithed_unit.ads/.adb`, e.g., a decision function built in Ticket 6–8 before Ticket 9 wires it into `bridge_main.adb`) was **silently skipped** (`227 checks`) by plain `gnatprove -P bridge.gpr`, and **analyzed and proved** (`231 checks`) once `-U --no-subprojects` was added!
   - **Fix:** Put `"-U", "--no-subprojects"` in `bridge.gpr`'s `package Prove`:
     - `-U` forces GNATprove to analyze **every** source file in `bridge.gpr` (including units not yet `with`ed by `bridge_main.adb`).
     - `--no-subprojects` restricts analysis strictly to the root project (`bridge.gpr`), providing defense-in-depth so no withed subproject (`sparklib`, `aunit`, or future crates) is ever analyzed.
3. **Splitting `gnat.adc` (global) vs `spark.adc` (local to `bridge.gpr`):**
   - Per SPARK UG Appendix C, `Builder.Global_Configuration_Pragmas` is read **only from the root project** (never inherited from a `with`ed project), whereas `Compiler.Local_Configuration_Pragmas` applies only to the sources of the project that declares it.
   - Therefore:
     - **`gnat.adc`** (referenced by `Builder.Global_Configuration_Pragmas` in **both** `bridge.gpr` and `tests/tests.gpr`): holds **only** `pragma Profile (Jorvik);` and `pragma Partition_Elaboration_Policy (Sequential);`. Both projects and AUnit share the exact same tasking profile (ADR-0014 Q13 — zero rebuild churn of AUnit!).
     - **`spark.adc`** (referenced by `Compiler.Local_Configuration_Pragmas` in **`bridge.gpr` only**): holds `pragma SPARK_Mode (On);`. This guarantees **no file in `ada/src/` can accidentally omit `SPARK_Mode` and be silently skipped by GNATprove**, while `tests/tests.gpr` and AUnit remain full Ada without needing `SPARK_Mode => Off` boilerplate on every test file! The three ADR-0014 boundary bodies explicitly override with `package body ... with SPARK_Mode => Off`.
4. **Per-file `Proof_Switches` overrides (ADR-0014 Q14):**
   - Per SPARK UG Appendix C, if a specific unit needs a higher level or step limit, specify it on the **body** file (`.adb`) in `bridge.gpr`'s `package Prove`, with a comment explaining why:
     ```ada
     package Prove is
        for Proof_Switches ("Ada") use
          ("-U", "--no-subprojects", "--mode=all", "--level=2",
           "--checks-as-errors=on", "--warnings=error", "-j0");
        --  Example per-unit override (must use .adb when unit has a body):
        --  for Proof_Switches ("heavy_unit.adb") use ("--level=3");
     end Prove;
     ```
   - Allowed file-specific switches (SPARK UG Appendix C): `--steps`, `--timeout`, `--memlimit`, `--proof`, `--prover`, `--level`, `--mode`, `--counterexamples`, `--no-inlining`, `--no-loop-unrolling`, `--proof-warnings`, `--pedantic`, `--info`, `-W`, `-A`, `-D`. Command-line switches take priority over `Proof_Switches ("Ada")`, and file-specific `Proof_Switches ("file.adb")` take priority over `Proof_Switches ("Ada")`.
   - Note: `Excluded_Source_Files` is **not needed** for AUnit tests when tests live in `tests/` under `tests/tests.gpr` (outside `bridge.gpr`'s `for Source_Dirs use ("src");`), which is strictly cleaner than mixing test and production sources in one directory and filtering with `Excluded_Source_Files`.

### 4.2 Verified Minimal GPR / Alire Blueprint for `#122`

```toml
# ada/alire.toml (relevant excerpts; see also #118 for [[actions]])
project-files = ["bridge.gpr"]

[configuration]
auto_gpr_with = false

[[depends-on]]
gnat_native = "=16.1.0"
gnatprove   = "=16.2.0"
sparklib    = "=16.1.0"
aunit       = "=26.0.0"
```

```ada
--  ada/gnat.adc  (Global_Configuration_Pragmas for BOTH bridge.gpr and tests/tests.gpr)
pragma Profile (Jorvik);
pragma Partition_Elaboration_Policy (Sequential);
```

```ada
--  ada/spark.adc  (Local_Configuration_Pragmas for bridge.gpr ONLY)
pragma SPARK_Mode (On);
```

```ada
--  ada/bridge.gpr
with "sparklib.gpr";

project Bridge is
   for Source_Dirs use ("src");
   for Object_Dir  use "obj";
   for Exec_Dir    use "bin";
   for Main        use ("bridge_main.adb");

   package Builder is
      for Global_Configuration_Pragmas use "gnat.adc";
   end Builder;

   package Compiler is
      for Default_Switches ("Ada") use ("-gnat2022", "-gnatwa", "-gnatwe");
      for Local_Configuration_Pragmas use "spark.adc";
   end Compiler;

   package Prove is
      for Proof_Switches ("Ada") use
        ("-U", "--no-subprojects", "--mode=all", "--level=2",
         "--checks-as-errors=on", "--warnings=error", "-j0");
   end Prove;
end Bridge;
```

```ada
--  ada/tests/tests.gpr
with "../bridge.gpr";
with "aunit.gpr";

project Tests is
   for Source_Dirs use (".");
   for Object_Dir  use "obj";
   for Exec_Dir    use "bin";
   for Main        use ("test_runner.adb");

   package Builder is
      for Global_Configuration_Pragmas use "../gnat.adc";
   end Builder;

   package Compiler is
      for Default_Switches ("Ada") use ("-gnat2022", "-gnatwa", "-gnatwe");
   end Compiler;
end Tests;
```

**Note on `Test_Runner` and `OS_Exit`:** If `tests/tests.gpr` `with`s any package from `bridge.gpr` that declares library-level Jorvik tasks, those tasks will be activated under `Partition_Elaboration_Policy (Sequential)` when `test_runner` starts, so `test_runner` should also terminate via `OS_Exit_Boundary.Halt ((if Status = AUnit.Success then 0 else 1))` (after flushing output) so the AUnit process never hangs waiting for nonterminating library tasks! Better yet, keep the pure decision functions and hardware decision functions in task-free packages so unit tests never even activate the bridge tasks, and launch the `bridge` executable as a child process per scenario file/run per ADR-0014.

---

## 5. Primary Source Index

| Source | Exact Reference |
|---|---|
| SPARKlib 16.1.0 (`6d13c714`) | `src/full/spark.ads` (assertion levels `SPARKlib_Defensive`, `SPARKlib_Logic`, `SPARKlib_Full`), `src/full/spark-containers-functional-vectors.ads`, `src/full/spark-containers-functional-infinite_sequences.ads`, `src/spark-containers-functional-vectors.adb:12`, `src/spark-containers-functional-infinite_sequences.adb:10`, `src/spark-containers-parameter_checks.ads`, `sparklib.gpr:23-29`, `alire.toml:21-39` |
| GNAT 16.1.0 & GNATprove 16.2.0 runtime | `adainclude/a-reatim.ads:46-193`, `adainclude/a-reatim.adb:46-387`, `adainclude/g-os_lib.ads`, `adainclude/s-os_lib.ads:1055-1056` |
| GNATprove 16.2.0 Why3 theories | `share/spark/theories/ada__model.mlw:937-1064` (`Real_time__model`), `share/spark/theories/_gnatprove_standard.mlw:273-288` (`Int_Division`) |
| `AdaCore/spark2014` | [`src/why/why-gen-hardcoded.adb`](https://github.com/AdaCore/spark2014/blob/master/src/why/why-gen-hardcoded.adb) (lines 66–340, 421–440, 1450–1665, 2058–2100), [`src/flow/flow_generated_globals-partial.adb`](https://github.com/AdaCore/spark2014/blob/master/src/flow/flow_generated_globals-partial.adb) (lines 517–521, 832–846), [`src/flow/flow-analysis.adb`](https://github.com/AdaCore/spark2014/blob/master/src/flow/flow-analysis.adb) (lines 5320–5450), [`src/gnatprove/gnatprove_build.adb`](https://github.com/AdaCore/spark2014/blob/master/src/gnatprove/gnatprove_build.adb) (lines 341–415) |
| SPARK 2022 User's Guide | [§5.2.8–5.2.10](https://docs.adacore.com/spark2014-docs/html/ug/en/source/subprogram_contracts.html), [§5.10](https://docs.adacore.com/spark2014-docs/html/ug/en/source/concurrency.html), [§5.11](https://docs.adacore.com/spark2014-docs/html/ug/en/source/spark_libraries.html), [§7.1.1 & §7.1.5](https://docs.adacore.com/spark2014-docs/html/ug/en/source/how_to_run_gnatprove.html), [Appendix C (Project Attributes)](https://docs.adacore.com/spark2014-docs/html/ug/en/appendix/project_attributes.html) |
| SPARK 2022 Reference Manual | [§6 (Subprograms / §6.9 Ghost Entities)](https://docs.adacore.com/spark2014-docs/html/lrm/subprograms.html), [§9 (Tasks and Synchronization)](https://docs.adacore.com/spark2014-docs/html/lrm/tasks-and-synchronization.html) |
| Ada 2022 Reference Manual | [D.7 (Tasking Restrictions / `Pure_Barriers`)](https://www.adaic.org/resources/add_content/standards/22rm/html/RM-D-7.html), [D.8 (Monotonic Time)](https://www.adaic.org/resources/add_content/standards/22rm/html/RM-D-8.html), [D.13 (Ravenscar and Jorvik Profiles)](https://www.adaic.org/resources/add_content/standards/22rm/html/RM-D-13.html), [H.6 (`Partition_Elaboration_Policy`)](https://www.adaic.org/resources/add_content/standards/22rm/html/RM-H-6.html) |
| AUnit 26.0.0 & Alire 2.1.1 | `aunit_26.0.0/lib/gnat/aunit.gpr`, `aunit_26.0.0/alire.toml:24-25`, [`alire` `v2.1.1/doc/catalog-format-spec.md`](https://github.com/alire-project/alire/blob/v2.1.1/doc/catalog-format-spec.md) (lines 438–443, 544–545) |
