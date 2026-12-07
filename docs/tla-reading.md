# Reading the TLA+ model without learning TLA+

`model/LiftBridge.tla` is the same three controllers as Figures 4 to 6 in `SPEC.md`. TLC checks every interleaving of them. The diagrams are the picture. This note is how to use both when nobody on the team writes TLA+.

[ADR-0012](adr/0012-tla-model-and-safety-only-checker.md) keeps exactly two representations: the model, and those figures. A generated third state diagram was rejected. The walkthrough below is a reading of Figure 3 for three stories. If it and `SPEC.md` ever disagree, `SPEC.md` and the model win.

## Look here first

| Question | Where |
|---|---|
| What does each controller do? | `SPEC.md`, Figures 4, 5 and 6. GitHub renders the Mermaid. |
| What is one boat opening, message by message? | `SPEC.md`, Figure 3 (scenario S1), and the same opening played from the expected log at [site/s1.html](../site/s1.html). That page names the transition ids (`T1`, `T3`, `T13`, …). |
| Where are the controller states and the five booleans during an opening? | [tla-walkthrough.html](tla-walkthrough.html). Three stories: a boat passes, a car is still on the span, the boat turns back. Each step names the operator in the model. Open the file in a browser. Arrow keys step through it. |
| What must never happen? | `SPEC.md`, section 2.2, properties P1, P2, P3, P9, P12, P13, P14. The model checks the same facts under the names `Inv_P1` and so on. |
| Did a change break the protocol? | The `tlc` job in `.github/workflows/ci.yml`. A green run means every interleaving it explores still satisfies those invariants. |

The full state space is not a useful picture. With two cars and two boats (`model/LiftBridge.cfg`) TLC explores thousands of states, because queues, timers, cars and boats combine. Figures 4 to 6 are the machines. TLC is the check that every scheduling of those machines still obeys the properties.

## A transition is one operator

Each arrow in the figures is one definition in the model. The comment names the transition. `T3` in Figure 4 is `T3_RoadRevokeOpen`:

```tla
\* Implements: T3 (Open -> Closing: Revoke / Light(Red), Barriers(Down), StartTimer(BARRIER_TIME))
T3_RoadRevokeOpen ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "Revoke"
    /\ roadCtrl = "Open"
    /\ roadCtrl' = "Closing"
    /\ roadTimer' = TRUE
    /\ hwRoadInbox' = hwRoadInbox \o <<"LightRed", "BarriersDownCmd">>
```

Read it as a sentence:

- `/\` joins conditions that must all hold. `\/` offers alternatives.
- An unprimed name is the value now. `roadCtrl'` is the value after this step.
- `UNCHANGED <<...>>` lists what this step does not touch.
- `Head` and `Tail` are the front and the rest of a FIFO inbox.

`Next` is the disjunction of every such step, including cars, boats and the fake hardware. `Spec` says: start from `Init`, take `Next` forever, and be fair so a step that stays enabled eventually happens. Fairness is why "a waiting boat eventually gets a green signal, unless it turns back or something faults" can be stated. The bounded times (30 s, 20 s) are not in this model. Those are `tracecheck`'s `within` bounds in the expected logs. TLC checks the untimed safety and liveness only.

## What a failing TLC run looks like

The job runs:

```bash
java -cp tla2tools.jar tlc2.TLC -workers auto -coverage 1 -cleanup \
  -config model/LiftBridge.cfg model/LiftBridge.tla
```

Java 17 and `tla2tools.jar` v1.7.4, as in the workflow. A failure names the invariant (`Error: Invariant Inv_P1 is violated`), then a numbered trace. Each state header names the operator that produced it, with the module and the source lines:

```text
State 4: <T3_RoadRevokeOpen line … of module LiftBridge>
```

The body under that header is every variable after the step. The name in angle brackets is the arrow. Match `T3_RoadRevokeOpen` to Figure 4 (`T3`, the road leaving `Open`). Compare that state with the one before it. The variables that differ are the effect of the arrow. The trace is one concrete run TLC found, usually a short one, not a claim that this is the only bad run.

The same log's coverage section lists how often each operator fired. CI requires every live transition operator to have fired at least once. A `0` there means that arrow is unreachable in the model, which is a bug in the model or a transition the figures still draw.

The TLA+ extension for Visual Studio Code can show that trace as a tree. It does not require writing any TLA+. The Toolbox can draw a state graph of the whole cross-product. Skip that graph. It is the thousands of combined states, not Figures 4 to 6.

## Enough syntax to read a counterexample

| In the trace or the file | Meaning |
|---|---|
| `/\` and `\/` | and, or |
| `x'` | `x` after this step |
| `<<>>` | empty sequence (an empty inbox) |
| `Head(q)`, `Tail(q)` | front message, inbox after removing it |
| `q \o <<m>>` | inbox with `m` added at the end |
| `UNCHANGED` | these variables stay as they are |
| `[]P` | `P` is true in every state |
| `P ~> Q` | if `P` becomes true, `Q` eventually does |

The variables worth watching are the three controller states (`roadCtrl`, `riverCtrl`, `spanCtrl`) and the five booleans in the state-variables table of `SPEC.md` section 3.3: `clear`, `revoked`, `waiting`, `confirmed`, `requested`. The `log*` variables are a shadow of the event log, used only so the invariants can talk about P1 to P14. The `hw*` variables are the fake hardware behind the queues.
