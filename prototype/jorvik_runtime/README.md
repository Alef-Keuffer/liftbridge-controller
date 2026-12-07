# Throwaway Prototype: Jorvik Runtime Architecture (#121)

> **PROTOTYPE — DO NOT MERGE.** Throwaway skeleton captured on branch `prototype/jorvik-runtime-architecture` as the primary-source artifact for Wayfinder ticket #121 (*Jorvik runtime architecture prototype: Bridge.start, priorities, RunContext, and stop acknowledgement*), parent map #117 (*Ada/SPARK implementation design map (ADR-0014)*).

## Verified with
- `gnat_native=16.1.0`, `gprbuild=26.0.1`, `gnatprove=16.2.0`, `sparklib=16.1.0`
- Build: `gprbuild -P prototype_bridge.gpr -p` (`-gnat2022 -gnatwa -gnatwe -gnata`, 0 warnings)
- Proof: `gnatprove -P prototype_bridge.gpr` (`--mode=all --level=2 --checks-as-errors=on --warnings=error -U --no-subprojects -j0`) -> **1337/1337 checks proved**, 0 warnings, 0 `pragma Annotate`, 0 `pragma Assume`.

## Run
```bash
printf "scenarios/s1_main.txt\nprototype_actual.txt\n" | ./bin/bridge_main
printf "%s\n" "--fail-early" | ./bin/bridge_main
printf "%s\n%s\n" "--spawn-self" "prototype_actual.txt" | ./bin/bridge_main
```
