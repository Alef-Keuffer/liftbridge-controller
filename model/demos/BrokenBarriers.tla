--------------------------- MODULE BrokenBarriers ---------------------------
(*
 * Mutant model (ADR-0015, Showcase Q16): a broken design that TLC must reject.
 *
 * On Revoke, the broken road controller commands Light(Red) and Barriers(Down)
 * and releases the span at once, without waiting for BarriersDown (T3 and T4
 * merged into one step). The span controller may then raise the span while
 * the barriers are still lowering, which breaks the physical P1 invariant.
 * Everything else is the unchanged model; tlc.yml asserts that TLC fails
 * with Inv_Phys_P1.
 *)
EXTENDS LiftBridge

\* T3 mutated: Open -> Closed on Revoke, with Release sent before the barriers are down.
T3_BrokenRevokeOpen ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "Revoke"
    /\ roadCtrl = "Open"
    /\ roadInbox' = Tail(roadInbox)
    /\ roadCtrl' = "Closed"
    /\ hwRoadInbox' = hwRoadInbox \o <<"LightRed", "BarriersDownCmd">>
    /\ spanInbox' = Append(spanInbox, "ReleaseRoad")
    /\ logRoadLight' = "Red"
    /\ logBarriersUp' = FALSE
    /\ UNCHANGED <<clear, revoked, roadTimer, riverVars,
                   spanCtrl, requested, spanTimer,
                   hwRoadLight, hwBarriers, hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox,
                   envVars,
                   logSpanPos, logBarriersDown, logSpanClear, logChannelOccupied,
                   logBoatSignal, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logP12Broken, logSignalRedState, logP13Broken>>

\* Next with T3 replaced by its mutant; every other action is the model's own.
BrokenNext ==
    \/ (RoadRecv /\ ~T3_RoadRevokeOpen)
    \/ T3_BrokenRevokeOpen
    \/ RoadMinOpenTimeout
    \/ RoadFaultTimeout
    \/ RiverRecv
    \/ T18_RiverTimeoutGiveUp
    \/ SpanRecv
    \/ SpanFaultTimeout
    \/ HwRoadProcess
    \/ HwBarriersFinish
    \/ HwRiverProcess
    \/ HwSpanProcess
    \/ HwSpanFinish
    \/ CarEnter
    \/ CarLeave
    \/ BoatArrive
    \/ BoatTurnBack
    \/ BoatPass
    \/ BoatLeave
    \/ FaultStutter

\* Safety only: the counterexample is a finite prefix, so no fairness is needed.
BrokenSpec == Init /\ [][BrokenNext]_vars
=============================================================================
