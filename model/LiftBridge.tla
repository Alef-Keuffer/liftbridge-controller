---------------------------- MODULE LiftBridge ----------------------------
(*
 * Formal TLA+ model of the lift bridge controller (post-ADR-0011, ADR-0012).
 *
 * Models:
 *   - M1: road controller (T1-T8, T26, T27, T31-T33; T21 withdrawn)
 *   - M2: river controller (T9-T12, T18-T20, T22-T25, T35, and SignalRed in Passing)
 *   - M3: span controller (T13-T17, T28-T30, T34)
 *   - Single-thread FIFO hardware for road, river, and span (SPEC.md, section 3.1)
 *   - Nondeterministic timers (D15, D18, D19), cars (AS1), boats (AS2), and
 *     movement faults (E2, E3, D6).
 *
 * Verifies: P1, P2, P3, P9, P12, P13, P14, C1 bounded-queue headroom,
 * deadlock-freedom outside Fault, temporal liveness under weak fairness,
 * and 100% transition coverage.
 *
 * Run locally (requires Java 11+ and tla2tools.jar v1.7.4):
 *   java -XX:+UseParallelGC -cp tla2tools.jar tlc2.TLC \
 *     -workers auto -coverage 1 -cleanup \
 *     -config model/LiftBridge.cfg model/LiftBridge.tla
 *)

EXTENDS Naturals, Sequences

CONSTANTS
    MaxCars,        \* Maximum simultaneous cars on the span
    MaxBoats,       \* Maximum simultaneous boats at approach + channel
    EnvRoadCap,     \* Max roadInbox length allowing a new car entry
    EnvRiverCap,    \* Max riverInbox length allowing a new boat arrival
    QueueCap        \* Bounded inbox capacity verified across all 6 inboxes (C1, >= 16)

ASSUME MaxCars \in Nat /\ MaxCars >= 1
ASSUME MaxBoats \in Nat /\ MaxBoats >= 2
ASSUME EnvRoadCap \in Nat /\ EnvRoadCap >= 1
ASSUME EnvRiverCap \in Nat /\ EnvRiverCap >= 1
ASSUME QueueCap \in Nat /\ QueueCap >= 16

VARIABLES
    \* M1: Road controller
    roadCtrl,       \* {"Open", "Closing", "WaitingClear", "Closed", "Reopening", "MinOpen", "Fault"}
    clear,          \* BOOLEAN: whether the span is clear of cars (D11)
    revoked,        \* BOOLEAN: whether Revoke arrived during Closed/Reopening/MinOpen (D18)
    roadTimer,      \* BOOLEAN: whether the road controller's one timer is running (D15)
    roadInbox,      \* Bounded FIFO inbox (from hwRoad and span controller)

    \* M2: River controller
    riverCtrl,      \* {"Idle", "Waiting", "Entering", "Passing", "Confirming"}
    waiting,        \* BOOLEAN: whether a boat waits at the approach (D17)
    confirmed,      \* BOOLEAN: whether SignalRed confirmed the last Signal(Red) (ADR-0011)
    riverTimer,     \* BOOLEAN: whether the river controller's give-up timer is running (D15)
    riverInbox,     \* Bounded FIFO inbox (from hwRiver and span controller)

    \* M3: Span controller
    spanCtrl,       \* {"RoadHolds", "Revoking", "Raising", "RiverHolds", "Lowering", "Fault"}
    requested,      \* BOOLEAN: whether Request arrived during RiverHolds/Lowering (D18)
    spanTimer,      \* BOOLEAN: whether the span controller's movement timer is running (D15)
    spanInbox,      \* Bounded FIFO inbox (from road, river, and hwSpan)

    \* Fake/real hardware threads (single-thread FIFO behind queues, C2, D4)
    hwRoadLight,    \* {"Green", "Red"}
    hwBarriers,     \* {"Up", "Lowering", "Down", "Raising"}
    hwRoadInbox,    \* FIFO commands from road controller
    hwBoatSignal,   \* {"Red", "Green"}
    hwRiverInbox,   \* FIFO commands from river controller
    hwSpanPos,      \* {"Down", "Raising", "Raised", "Lowering"}
    hwSpanInbox,    \* FIFO commands from span controller

    \* Environment: cars and boats (AS1, AS2, AS3)
    spanCars,       \* 0..MaxCars
    approachBoats,  \* 0..MaxBoats
    channelBoats,   \* 0..MaxBoats

    \* Ghost state tracking the event log (SPEC.md, sections 2.2 and 3.1)
    logSpanPos,         \* {"Down", "Rising", "Raised", "Lowering"}
    logRoadLight,       \* {"Green", "Red"}
    logBarriersDown,    \* BOOLEAN: BarriersDown received with no Barriers(Up) since (P1)
    logBarriersUp,      \* BOOLEAN: BarriersUp received with no Barriers(Down)/(Up) since (P14)
    logSpanClear,       \* BOOLEAN: every SpanOccupied followed by SpanClear (P1)
    logChannelOccupied, \* BOOLEAN: ChannelOccupied with no ChannelClear since (P2)
    logBoatSignal,      \* {"Red", "Green"} (P3)
    logMinOpenElapsed,  \* BOOLEAN: ROAD_MIN_OPEN elapsed since last Light(Green) (P9)
    logRoadAlarmed,     \* BOOLEAN: Out(Road, Alarm) logged (P12)
    logSpanAlarmed,     \* BOOLEAN: Out(Span, Alarm) logged (P12)
    logP12Broken,       \* BOOLEAN: any Out(Road/Span, ...) logged after its Alarm (P12)
    logSignalRedState,  \* {"Init", "Green", "RedCmd", "RedConfirmed"} (P13)
    logP13Broken        \* BOOLEAN: Out(River, Release) without confirming SignalRed (P13)

roadVars  == <<roadCtrl, clear, revoked, roadTimer, roadInbox>>
riverVars == <<riverCtrl, waiting, confirmed, riverTimer, riverInbox>>
spanVars  == <<spanCtrl, requested, spanTimer, spanInbox>>
hwVars    == <<hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox>>
envVars   == <<spanCars, approachBoats, channelBoats>>
logVars   == <<logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
               logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
               logSpanAlarmed, logP12Broken, logSignalRedState, logP13Broken>>

vars == <<roadCtrl, clear, revoked, roadTimer, roadInbox,
          riverCtrl, waiting, confirmed, riverTimer, riverInbox,
          spanCtrl, requested, spanTimer, spanInbox,
          hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox,
          spanCars, approachBoats, channelBoats,
          logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
          logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
          logSpanAlarmed, logP12Broken, logSignalRedState, logP13Broken>>

RoadMsgs    == {"SpanOccupied", "SpanClear", "BarriersDown", "BarriersUp", "Revoke", "Granted"}
RiverMsgs   == {"ApproachOccupied", "ApproachClear", "ChannelOccupied", "ChannelClear", "SignalRed", "Granted"}
SpanMsgs    == {"Request", "ReleaseRoad", "ReleaseRiver", "Raised", "Down"}
HwRoadMsgs  == {"LightRed", "LightGreen", "BarriersDownCmd", "BarriersUpCmd", "Alarm"}
HwRiverMsgs == {"SignalGreen", "SignalRedCmd"}
HwSpanMsgs  == {"MotorRaise", "MotorLower", "Alarm"}

\*---------------------------------------------------------------------------
\* Initial state (AS3: at rest)
\*---------------------------------------------------------------------------
Init ==
    \* M1 at rest: road open, span clear, no Revoke kept, no timer
    /\ roadCtrl = "Open"
    /\ clear = TRUE
    /\ revoked = FALSE
    /\ roadTimer = FALSE
    /\ roadInbox = <<>>
    \* M2 at rest: idle, no boat waiting, boat signal red, no timer
    /\ riverCtrl = "Idle"
    /\ waiting = FALSE
    /\ confirmed = TRUE
    /\ riverTimer = FALSE
    /\ riverInbox = <<>>
    \* M3 at rest: road holds the span, no Request kept, no timer
    /\ spanCtrl = "RoadHolds"
    /\ requested = FALSE
    /\ spanTimer = FALSE
    /\ spanInbox = <<>>
    \* Hardware at rest (AS3: road light starts Green, boat signal starts Red,
    \* with no initial light message sent)
    /\ hwRoadLight = "Green"
    /\ hwBarriers = "Up"
    /\ hwRoadInbox = <<>>
    /\ hwBoatSignal = "Red"
    /\ hwRiverInbox = <<>>
    /\ hwSpanPos = "Down"
    /\ hwSpanInbox = <<>>
    \* Environment at rest (AS3)
    /\ spanCars = 0
    /\ approachBoats = 0
    /\ channelBoats = 0
    \* Ghost log state at rest (AS3)
    /\ logSpanPos = "Down"
    /\ logRoadLight = "Green"
    /\ logBarriersDown = FALSE
    /\ logBarriersUp = TRUE
    /\ logSpanClear = TRUE
    /\ logChannelOccupied = FALSE
    /\ logBoatSignal = "Red"
    /\ logMinOpenElapsed = TRUE
    /\ logRoadAlarmed = FALSE
    /\ logSpanAlarmed = FALSE
    /\ logP12Broken = FALSE
    /\ logSignalRedState = "Init"
    /\ logP13Broken = FALSE

\*---------------------------------------------------------------------------
\* Helper predicates
\*---------------------------------------------------------------------------
Faulted == (roadCtrl = "Fault") \/ (spanCtrl = "Fault")

\*===========================================================================
\* M1: ROAD CONTROLLER TRANSITIONS (SPEC.md, Figure 4)
\*===========================================================================

\* Implements: T1 (internal: SpanOccupied / clear = false, in all states except WaitingClear and Fault)
T1_RoadSpanOccupied ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "SpanOccupied"
    /\ roadCtrl \in {"Open", "Closing", "Closed", "Reopening", "MinOpen"}
    /\ roadInbox' = Tail(roadInbox)
    /\ clear' = FALSE
    /\ logSpanClear' = FALSE
    /\ UNCHANGED <<roadCtrl, revoked, roadTimer, riverVars, spanVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logP12Broken, logSignalRedState, logP13Broken>>

\* Implements: T2 (internal: SpanClear / clear = true, in all states except WaitingClear and Fault)
T2_RoadSpanClear ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "SpanClear"
    /\ roadCtrl \in {"Open", "Closing", "Closed", "Reopening", "MinOpen"}
    /\ roadInbox' = Tail(roadInbox)
    /\ clear' = TRUE
    /\ logSpanClear' = TRUE
    /\ UNCHANGED <<roadCtrl, revoked, roadTimer, riverVars, spanVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logP12Broken, logSignalRedState, logP13Broken>>

\* Implements: T3 (Open -> Closing: Revoke / Light(Red), Barriers(Down), StartTimer(BARRIER_TIME))
T3_RoadRevokeOpen ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "Revoke"
    /\ roadCtrl = "Open"
    /\ roadInbox' = Tail(roadInbox)
    /\ roadCtrl' = "Closing"
    /\ roadTimer' = TRUE
    /\ hwRoadInbox' = hwRoadInbox \o <<"LightRed", "BarriersDownCmd">>
    /\ logRoadLight' = "Red"
    /\ logBarriersUp' = FALSE
    /\ logP12Broken' = (logP12Broken \/ logRoadAlarmed)
    /\ UNCHANGED <<clear, revoked, riverVars, spanVars,
                   hwRoadLight, hwBarriers, hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox,
                   envVars,
                   logSpanPos, logBarriersDown, logSpanClear, logChannelOccupied,
                   logBoatSignal, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logSignalRedState, logP13Broken>>

\* Implements: T4 (Closing -> Closed: BarriersDown [clear] / StopTimer, Release)
T4_RoadBarriersDownClear ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "BarriersDown"
    /\ roadCtrl = "Closing"
    /\ clear = TRUE
    /\ roadInbox' = Tail(roadInbox)
    /\ roadCtrl' = "Closed"
    /\ roadTimer' = FALSE
    /\ spanInbox' = Append(spanInbox, "ReleaseRoad")
    /\ logBarriersDown' = TRUE
    /\ logBarriersUp' = FALSE
    /\ logP12Broken' = (logP12Broken \/ logRoadAlarmed)
    /\ UNCHANGED <<clear, revoked, riverVars,
                   spanCtrl, requested, spanTimer,
                   hwVars, envVars,
                   logSpanPos, logRoadLight, logSpanClear, logChannelOccupied,
                   logBoatSignal, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logSignalRedState, logP13Broken>>

\* Implements: T5 (Closing -> WaitingClear: BarriersDown [not clear] / StopTimer)
T5_RoadBarriersDownOccupied ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "BarriersDown"
    /\ roadCtrl = "Closing"
    /\ clear = FALSE
    /\ roadInbox' = Tail(roadInbox)
    /\ roadCtrl' = "WaitingClear"
    /\ roadTimer' = FALSE
    /\ logBarriersDown' = TRUE
    /\ logBarriersUp' = FALSE
    /\ logP12Broken' = (logP12Broken \/ logRoadAlarmed)
    /\ UNCHANGED <<clear, revoked, riverVars, spanVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logSpanClear, logChannelOccupied,
                   logBoatSignal, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logSignalRedState, logP13Broken>>

\* Implements: T6 (WaitingClear -> Closed: SpanClear / clear = true, Release)
T6_RoadSpanClearWaiting ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "SpanClear"
    /\ roadCtrl = "WaitingClear"
    /\ roadInbox' = Tail(roadInbox)
    /\ roadCtrl' = "Closed"
    /\ clear' = TRUE
    /\ spanInbox' = Append(spanInbox, "ReleaseRoad")
    /\ logSpanClear' = TRUE
    /\ logP12Broken' = (logP12Broken \/ logRoadAlarmed)
    /\ UNCHANGED <<revoked, roadTimer, riverVars,
                   spanCtrl, requested, spanTimer,
                   hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logSignalRedState, logP13Broken>>

\* Implements: T7 (Closed -> Reopening: Granted / Barriers(Up), StartTimer(BARRIER_TIME))
T7_RoadGranted ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "Granted"
    /\ roadCtrl = "Closed"
    /\ roadInbox' = Tail(roadInbox)
    /\ roadCtrl' = "Reopening"
    /\ roadTimer' = TRUE
    /\ hwRoadInbox' = Append(hwRoadInbox, "BarriersUpCmd")
    /\ logBarriersDown' = FALSE
    /\ logBarriersUp' = FALSE
    /\ logP12Broken' = (logP12Broken \/ logRoadAlarmed)
    /\ UNCHANGED <<clear, revoked, riverVars, spanVars,
                   hwRoadLight, hwBarriers, hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox,
                   envVars,
                   logSpanPos, logRoadLight, logSpanClear, logChannelOccupied,
                   logBoatSignal, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logSignalRedState, logP13Broken>>

\* Implements: T8 (Reopening -> MinOpen: BarriersUp / StopTimer, Light(Green), StartTimer(ROAD_MIN_OPEN))
T8_RoadBarriersUp ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "BarriersUp"
    /\ roadCtrl = "Reopening"
    /\ roadInbox' = Tail(roadInbox)
    /\ roadCtrl' = "MinOpen"
    /\ roadTimer' = TRUE
    /\ hwRoadInbox' = Append(hwRoadInbox, "LightGreen")
    /\ logBarriersUp' = TRUE
    /\ logBarriersDown' = FALSE
    /\ logRoadLight' = "Green"
    /\ logMinOpenElapsed' = FALSE
    /\ logP12Broken' = (logP12Broken \/ logRoadAlarmed)
    /\ UNCHANGED <<clear, revoked, riverVars, spanVars,
                   hwRoadLight, hwBarriers, hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox,
                   envVars,
                   logSpanPos, logSpanClear, logChannelOccupied, logBoatSignal,
                   logRoadAlarmed, logSpanAlarmed, logSignalRedState, logP13Broken>>

\* Implements: T26 (Closing -> Fault: Timeout / Alarm)
T26_RoadTimeoutClosing ==
    /\ roadCtrl = "Closing"
    /\ roadTimer = TRUE
    /\ roadCtrl' = "Fault"
    /\ roadTimer' = FALSE
    /\ hwRoadInbox' = Append(hwRoadInbox, "Alarm")
    /\ logP12Broken' = (logP12Broken \/ logRoadAlarmed)
    /\ logRoadAlarmed' = TRUE
    /\ UNCHANGED <<clear, revoked, roadInbox, riverVars, spanVars,
                   hwRoadLight, hwBarriers, hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox,
                   envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed,
                   logSpanAlarmed, logSignalRedState, logP13Broken>>

\* Implements: T27 (Reopening -> Fault: Timeout / Alarm)
T27_RoadTimeoutReopening ==
    /\ roadCtrl = "Reopening"
    /\ roadTimer = TRUE
    /\ roadCtrl' = "Fault"
    /\ roadTimer' = FALSE
    /\ hwRoadInbox' = Append(hwRoadInbox, "Alarm")
    /\ logP12Broken' = (logP12Broken \/ logRoadAlarmed)
    /\ logRoadAlarmed' = TRUE
    /\ UNCHANGED <<clear, revoked, roadInbox, riverVars, spanVars,
                   hwRoadLight, hwBarriers, hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox,
                   envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed,
                   logSpanAlarmed, logSignalRedState, logP13Broken>>

\* Implements: T31 in Closed (internal: Revoke / revoked = true)
T31a_RoadRevokeClosed ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "Revoke"
    /\ roadCtrl = "Closed"
    /\ roadInbox' = Tail(roadInbox)
    /\ revoked' = TRUE
    /\ UNCHANGED <<roadCtrl, clear, roadTimer, riverVars, spanVars, hwVars, envVars, logVars>>

\* Implements: T31 in Reopening (internal: Revoke / revoked = true)
T31b_RoadRevokeReopening ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "Revoke"
    /\ roadCtrl = "Reopening"
    /\ roadInbox' = Tail(roadInbox)
    /\ revoked' = TRUE
    /\ UNCHANGED <<roadCtrl, clear, roadTimer, riverVars, spanVars, hwVars, envVars, logVars>>

\* Implements: T31 in MinOpen (internal: Revoke / revoked = true)
T31c_RoadRevokeMinOpen ==
    /\ roadInbox /= <<>>
    /\ Head(roadInbox) = "Revoke"
    /\ roadCtrl = "MinOpen"
    /\ roadInbox' = Tail(roadInbox)
    /\ revoked' = TRUE
    /\ UNCHANGED <<roadCtrl, clear, roadTimer, riverVars, spanVars, hwVars, envVars, logVars>>

\* Implements: T32 (MinOpen -> Closing: Timeout [revoked] / revoked = false, Light(Red), Barriers(Down), StartTimer(BARRIER_TIME))
T32_RoadMinOpenRevoked ==
    /\ roadCtrl = "MinOpen"
    /\ roadTimer = TRUE
    /\ revoked = TRUE
    /\ roadCtrl' = "Closing"
    /\ revoked' = FALSE
    /\ roadTimer' = TRUE
    /\ hwRoadInbox' = hwRoadInbox \o <<"LightRed", "BarriersDownCmd">>
    /\ logMinOpenElapsed' = TRUE
    /\ logRoadLight' = "Red"
    /\ logBarriersUp' = FALSE
    /\ logP12Broken' = (logP12Broken \/ logRoadAlarmed)
    /\ UNCHANGED <<clear, roadInbox, riverVars, spanVars,
                   hwRoadLight, hwBarriers, hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox,
                   envVars,
                   logSpanPos, logBarriersDown, logSpanClear, logChannelOccupied,
                   logBoatSignal, logRoadAlarmed, logSpanAlarmed,
                   logSignalRedState, logP13Broken>>

\* Implements: T33 (MinOpen -> Open: Timeout [not revoked])
T33_RoadMinOpenDone ==
    /\ roadCtrl = "MinOpen"
    /\ roadTimer = TRUE
    /\ revoked = FALSE
    /\ roadCtrl' = "Open"
    /\ roadTimer' = FALSE
    /\ logMinOpenElapsed' = TRUE
    /\ UNCHANGED <<clear, revoked, roadInbox, riverVars, spanVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logRoadAlarmed, logSpanAlarmed,
                   logP12Broken, logSignalRedState, logP13Broken>>

\* Implements: D6, D14, C1 (in Fault, the road controller thread stays alive,
\* drains and logs every incoming message, and ignores it until stop)
RoadFaultIgnore ==
    /\ roadInbox /= <<>>
    /\ roadCtrl = "Fault"
    /\ LET m == Head(roadInbox) IN
       /\ roadInbox' = Tail(roadInbox)
       /\ logSpanClear' = IF m = "SpanOccupied" THEN FALSE
                          ELSE IF m = "SpanClear" THEN TRUE
                          ELSE logSpanClear
       /\ logBarriersDown' = IF m = "BarriersDown" THEN TRUE
                             ELSE IF m = "BarriersUp" THEN FALSE
                             ELSE logBarriersDown
       /\ logBarriersUp' = IF m = "BarriersUp" THEN TRUE
                           ELSE IF m = "BarriersDown" THEN FALSE
                           ELSE logBarriersUp
    /\ UNCHANGED <<roadCtrl, clear, revoked, roadTimer, riverVars, spanVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logChannelOccupied, logBoatSignal,
                   logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed, logP12Broken,
                   logSignalRedState, logP13Broken>>

\* Implements: D14 (unexpected road message outside Fault is ignored, and still logged)
RoadUnexpectedIgnore ==
    /\ roadInbox /= <<>>
    /\ roadCtrl /= "Fault"
    /\ LET m == Head(roadInbox) IN
       /\ \/ (m = "SpanOccupied" /\ roadCtrl = "WaitingClear")
          \/ (m = "Revoke" /\ roadCtrl \in {"Closing", "WaitingClear"})
          \/ (m = "BarriersDown" /\ roadCtrl /= "Closing")
          \/ (m = "BarriersUp" /\ roadCtrl /= "Reopening")
          \/ (m = "Granted" /\ roadCtrl /= "Closed")
       /\ roadInbox' = Tail(roadInbox)
       /\ logSpanClear' = IF m = "SpanOccupied" THEN FALSE
                          ELSE IF m = "SpanClear" THEN TRUE
                          ELSE logSpanClear
       /\ logBarriersDown' = IF m = "BarriersDown" THEN TRUE
                             ELSE IF m = "BarriersUp" THEN FALSE
                             ELSE logBarriersDown
       /\ logBarriersUp' = IF m = "BarriersUp" THEN TRUE
                           ELSE IF m = "BarriersDown" THEN FALSE
                           ELSE logBarriersUp
    /\ UNCHANGED <<roadCtrl, clear, revoked, roadTimer, riverVars, spanVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logChannelOccupied, logBoatSignal,
                   logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed, logP12Broken,
                   logSignalRedState, logP13Broken>>

\*===========================================================================
\* M2: RIVER CONTROLLER TRANSITIONS (post-ADR-0011)
\*===========================================================================

\* Implements: T9 (Idle -> Waiting: ApproachOccupied / waiting = true, Request)
T9_RiverApproachIdle ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "ApproachOccupied"
    /\ riverCtrl = "Idle"
    /\ riverInbox' = Tail(riverInbox)
    /\ riverCtrl' = "Waiting"
    /\ waiting' = TRUE
    /\ spanInbox' = Append(spanInbox, "Request")
    /\ UNCHANGED <<confirmed, riverTimer, roadVars,
                   spanCtrl, requested, spanTimer,
                   hwVars, envVars, logVars>>

\* Implements: T10 (Waiting -> Entering: Granted / Signal(Green), StartTimer(BOAT_GIVE_UP))
T10_RiverGranted ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "Granted"
    /\ riverCtrl = "Waiting"
    /\ riverInbox' = Tail(riverInbox)
    /\ riverCtrl' = "Entering"
    /\ riverTimer' = TRUE
    /\ hwRiverInbox' = Append(hwRiverInbox, "SignalGreen")
    /\ logBoatSignal' = "Green"
    /\ logSignalRedState' = "Green"
    /\ UNCHANGED <<waiting, confirmed, roadVars, spanVars,
                   hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwSpanPos, hwSpanInbox,
                   envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logP12Broken, logP13Broken>>

\* Implements: T11 (Entering -> Passing: ChannelOccupied / Signal(Red), StopTimer, confirmed = false)
T11_RiverChannelOccupiedEntering ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "ChannelOccupied"
    /\ riverCtrl = "Entering"
    /\ riverInbox' = Tail(riverInbox)
    /\ riverCtrl' = "Passing"
    /\ riverTimer' = FALSE
    /\ confirmed' = FALSE
    /\ hwRiverInbox' = Append(hwRiverInbox, "SignalRedCmd")
    /\ logChannelOccupied' = TRUE
    /\ logBoatSignal' = "Red"
    /\ logSignalRedState' = "RedCmd"
    /\ UNCHANGED <<waiting, roadVars, spanVars,
                   hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwSpanPos, hwSpanInbox,
                   envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logP12Broken, logP13Broken>>

\* Implements: T12 + T24 (Passing -> Waiting: ChannelClear [confirmed /\ waiting] / Request, Release)
T12_T24_RiverChannelClearWaiting ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "ChannelClear"
    /\ riverCtrl = "Passing"
    /\ confirmed = TRUE
    /\ waiting = TRUE
    /\ riverInbox' = Tail(riverInbox)
    /\ riverCtrl' = "Waiting"
    /\ spanInbox' = spanInbox \o <<"Request", "ReleaseRiver">>
    /\ logChannelOccupied' = FALSE
    /\ logP13Broken' = (logP13Broken \/ (logSignalRedState /= "RedConfirmed"))
    /\ logSignalRedState' = "Init"
    /\ UNCHANGED <<waiting, confirmed, riverTimer, roadVars,
                   spanCtrl, requested, spanTimer,
                   hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logBoatSignal, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logP12Broken>>

\* Implements: T12 + T25 (Passing -> Idle: ChannelClear [confirmed /\ not waiting] / Release)
T12_T25_RiverChannelClearIdle ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "ChannelClear"
    /\ riverCtrl = "Passing"
    /\ confirmed = TRUE
    /\ waiting = FALSE
    /\ riverInbox' = Tail(riverInbox)
    /\ riverCtrl' = "Idle"
    /\ spanInbox' = Append(spanInbox, "ReleaseRiver")
    /\ logChannelOccupied' = FALSE
    /\ logP13Broken' = (logP13Broken \/ (logSignalRedState /= "RedConfirmed"))
    /\ logSignalRedState' = "Init"
    /\ UNCHANGED <<waiting, confirmed, riverTimer, roadVars,
                   spanCtrl, requested, spanTimer,
                   hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logBoatSignal, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logP12Broken>>

\* Implements: T35 (Passing -> Confirming: ChannelClear [not confirmed])
T35_RiverChannelClearUnconfirmed ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "ChannelClear"
    /\ riverCtrl = "Passing"
    /\ confirmed = FALSE
    /\ riverInbox' = Tail(riverInbox)
    /\ riverCtrl' = "Confirming"
    /\ logChannelOccupied' = FALSE
    /\ UNCHANGED <<waiting, confirmed, riverTimer, roadVars, spanVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logBoatSignal, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logP12Broken, logSignalRedState, logP13Broken>>

\* Implements: ADR-0011 (internal in Passing: SignalRed / confirmed = true; needs T-id in #88, e.g. T36)
T36_RiverSignalRedPassing ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "SignalRed"
    /\ riverCtrl = "Passing"
    /\ riverInbox' = Tail(riverInbox)
    /\ confirmed' = TRUE
    /\ logSignalRedState' = IF logSignalRedState = "RedCmd" THEN "RedConfirmed" ELSE logSignalRedState
    /\ UNCHANGED <<riverCtrl, waiting, riverTimer, roadVars, spanVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logP12Broken, logP13Broken>>

\* Implements: T18 (Entering -> Confirming: Timeout / Signal(Red), confirmed = false)
T18_RiverTimeoutGiveUp ==
    /\ riverCtrl = "Entering"
    /\ riverTimer = TRUE
    /\ riverCtrl' = "Confirming"
    /\ riverTimer' = FALSE
    /\ confirmed' = FALSE
    /\ hwRiverInbox' = Append(hwRiverInbox, "SignalRedCmd")
    /\ logBoatSignal' = "Red"
    /\ logSignalRedState' = "RedCmd"
    /\ UNCHANGED <<waiting, riverInbox, roadVars, spanVars,
                   hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwSpanPos, hwSpanInbox,
                   envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logP12Broken, logP13Broken>>

\* Implements: T19 (Confirming -> Passing: ChannelOccupied)
T19_RiverChannelOccupiedConfirming ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "ChannelOccupied"
    /\ riverCtrl = "Confirming"
    /\ riverInbox' = Tail(riverInbox)
    /\ riverCtrl' = "Passing"
    /\ logChannelOccupied' = TRUE
    /\ UNCHANGED <<waiting, confirmed, riverTimer, roadVars, spanVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logBoatSignal, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logP12Broken, logSignalRedState, logP13Broken>>

\* Implements: T20 + T24 (Confirming -> Waiting: SignalRed [waiting] / confirmed = true, Request, Release)
T20_T24_RiverSignalRedWaiting ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "SignalRed"
    /\ riverCtrl = "Confirming"
    /\ waiting = TRUE
    /\ riverInbox' = Tail(riverInbox)
    /\ riverCtrl' = "Waiting"
    /\ confirmed' = TRUE
    /\ spanInbox' = spanInbox \o <<"Request", "ReleaseRiver">>
    /\ LET nextSig == IF logSignalRedState = "RedCmd" THEN "RedConfirmed" ELSE logSignalRedState IN
       /\ logP13Broken' = (logP13Broken \/ (nextSig /= "RedConfirmed"))
       /\ logSignalRedState' = "Init"
    /\ UNCHANGED <<waiting, riverTimer, roadVars,
                   spanCtrl, requested, spanTimer,
                   hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logP12Broken>>

\* Implements: T20 + T25 (Confirming -> Idle: SignalRed [not waiting] / confirmed = true, Release)
T20_T25_RiverSignalRedIdle ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "SignalRed"
    /\ riverCtrl = "Confirming"
    /\ waiting = FALSE
    /\ riverInbox' = Tail(riverInbox)
    /\ riverCtrl' = "Idle"
    /\ confirmed' = TRUE
    /\ spanInbox' = Append(spanInbox, "ReleaseRiver")
    /\ LET nextSig == IF logSignalRedState = "RedCmd" THEN "RedConfirmed" ELSE logSignalRedState IN
       /\ logP13Broken' = (logP13Broken \/ (nextSig /= "RedConfirmed"))
       /\ logSignalRedState' = "Init"
    /\ UNCHANGED <<waiting, riverTimer, roadVars,
                   spanCtrl, requested, spanTimer,
                   hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logP12Broken>>

\* Implements: T22 (internal: ApproachOccupied / waiting = true, in all states except Idle)
T22_RiverApproachOccupied ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "ApproachOccupied"
    /\ riverCtrl /= "Idle"
    /\ riverInbox' = Tail(riverInbox)
    /\ waiting' = TRUE
    /\ UNCHANGED <<riverCtrl, confirmed, riverTimer, roadVars, spanVars, hwVars, envVars, logVars>>

\* Implements: T23 (internal: ApproachClear / waiting = false, in all states)
T23_RiverApproachClear ==
    /\ riverInbox /= <<>>
    /\ Head(riverInbox) = "ApproachClear"
    /\ riverInbox' = Tail(riverInbox)
    /\ waiting' = FALSE
    /\ UNCHANGED <<riverCtrl, confirmed, riverTimer, roadVars, spanVars, hwVars, envVars, logVars>>

\* Implements: D14 (unexpected river message ignored and logged)
RiverIgnore ==
    /\ riverInbox /= <<>>
    /\ LET m == Head(riverInbox) IN
       /\ \/ (m = "Granted" /\ riverCtrl /= "Waiting")
          \/ (m = "ChannelOccupied" /\ riverCtrl \notin {"Entering", "Confirming"})
          \/ (m = "ChannelClear" /\ riverCtrl /= "Passing")
          \/ (m = "SignalRed" /\ riverCtrl \notin {"Passing", "Confirming"})
       /\ riverInbox' = Tail(riverInbox)
       /\ logChannelOccupied' = IF m = "ChannelOccupied" THEN TRUE
                                ELSE IF m = "ChannelClear" THEN FALSE
                                ELSE logChannelOccupied
       /\ logSignalRedState' = IF m = "SignalRed" /\ logSignalRedState = "RedCmd"
                               THEN "RedConfirmed" ELSE logSignalRedState
    /\ UNCHANGED <<riverCtrl, waiting, confirmed, riverTimer, roadVars, spanVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logBoatSignal, logMinOpenElapsed, logRoadAlarmed, logSpanAlarmed,
                   logP12Broken, logP13Broken>>

\*===========================================================================
\* M3: SPAN CONTROLLER TRANSITIONS (SPEC.md, Figure 6)
\*===========================================================================

\* Implements: T13 (RoadHolds -> Revoking: Request / Revoke)
T13_SpanRequestRoadHolds ==
    /\ spanInbox /= <<>>
    /\ Head(spanInbox) = "Request"
    /\ spanCtrl = "RoadHolds"
    /\ spanInbox' = Tail(spanInbox)
    /\ spanCtrl' = "Revoking"
    /\ roadInbox' = Append(roadInbox, "Revoke")
    /\ logP12Broken' = (logP12Broken \/ logSpanAlarmed)
    /\ UNCHANGED <<requested, spanTimer,
                   roadCtrl, clear, revoked, roadTimer,
                   riverVars, hwVars, envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logSignalRedState, logP13Broken>>

\* Implements: T14 (Revoking -> Raising: Release(Road) / Motor(Raise), StartTimer(SPAN_TIME))
T14_SpanReleaseRoad ==
    /\ spanInbox /= <<>>
    /\ Head(spanInbox) = "ReleaseRoad"
    /\ spanCtrl = "Revoking"
    /\ spanInbox' = Tail(spanInbox)
    /\ spanCtrl' = "Raising"
    /\ spanTimer' = TRUE
    /\ hwSpanInbox' = Append(hwSpanInbox, "MotorRaise")
    /\ logSpanPos' = "Rising"
    /\ logP12Broken' = (logP12Broken \/ logSpanAlarmed)
    /\ UNCHANGED <<requested, roadVars, riverVars,
                   hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwRiverInbox, hwSpanPos,
                   envVars,
                   logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logSignalRedState, logP13Broken>>

\* Implements: T15 (Raising -> RiverHolds: Raised / StopTimer, Granted(River))
T15_SpanRaised ==
    /\ spanInbox /= <<>>
    /\ Head(spanInbox) = "Raised"
    /\ spanCtrl = "Raising"
    /\ spanInbox' = Tail(spanInbox)
    /\ spanCtrl' = "RiverHolds"
    /\ spanTimer' = FALSE
    /\ riverInbox' = Append(riverInbox, "Granted")
    /\ logSpanPos' = "Raised"
    /\ logP12Broken' = (logP12Broken \/ logSpanAlarmed)
    /\ UNCHANGED <<requested, roadVars,
                   riverCtrl, waiting, confirmed, riverTimer,
                   hwVars, envVars,
                   logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logSignalRedState, logP13Broken>>

\* Implements: T16 (RiverHolds -> Lowering: Release(River) / Motor(Lower), StartTimer(SPAN_TIME))
T16_SpanReleaseRiver ==
    /\ spanInbox /= <<>>
    /\ Head(spanInbox) = "ReleaseRiver"
    /\ spanCtrl = "RiverHolds"
    /\ spanInbox' = Tail(spanInbox)
    /\ spanCtrl' = "Lowering"
    /\ spanTimer' = TRUE
    /\ hwSpanInbox' = Append(hwSpanInbox, "MotorLower")
    /\ logSpanPos' = "Lowering"
    /\ logP12Broken' = (logP12Broken \/ logSpanAlarmed)
    /\ UNCHANGED <<requested, roadVars, riverVars,
                   hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwRiverInbox, hwSpanPos,
                   envVars,
                   logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logSignalRedState, logP13Broken>>

\* Implements: T17 (Lowering -> RoadHolds: Down [not requested] / StopTimer, Granted(Road))
T17_SpanDownNotRequested ==
    /\ spanInbox /= <<>>
    /\ Head(spanInbox) = "Down"
    /\ spanCtrl = "Lowering"
    /\ requested = FALSE
    /\ spanInbox' = Tail(spanInbox)
    /\ spanCtrl' = "RoadHolds"
    /\ spanTimer' = FALSE
    /\ roadInbox' = Append(roadInbox, "Granted")
    /\ logSpanPos' = "Down"
    /\ logP12Broken' = (logP12Broken \/ logSpanAlarmed)
    /\ UNCHANGED <<requested,
                   roadCtrl, clear, revoked, roadTimer,
                   riverVars, hwVars, envVars,
                   logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logSignalRedState, logP13Broken>>

\* Implements: T34 (Lowering -> Revoking: Down [requested] / StopTimer, Revoke, Granted(Road), requested = false)
T34_SpanDownRequested ==
    /\ spanInbox /= <<>>
    /\ Head(spanInbox) = "Down"
    /\ spanCtrl = "Lowering"
    /\ requested = TRUE
    /\ spanInbox' = Tail(spanInbox)
    /\ spanCtrl' = "Revoking"
    /\ spanTimer' = FALSE
    /\ requested' = FALSE
    /\ roadInbox' = roadInbox \o <<"Revoke", "Granted">>
    /\ logSpanPos' = "Down"
    /\ logP12Broken' = (logP12Broken \/ logSpanAlarmed)
    /\ UNCHANGED <<roadCtrl, clear, revoked, roadTimer,
                   riverVars, hwVars, envVars,
                   logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logSignalRedState, logP13Broken>>

\* Implements: T28 (Raising -> Fault: Timeout / Alarm)
T28_SpanTimeoutRaising ==
    /\ spanCtrl = "Raising"
    /\ spanTimer = TRUE
    /\ spanCtrl' = "Fault"
    /\ spanTimer' = FALSE
    /\ hwSpanInbox' = Append(hwSpanInbox, "Alarm")
    /\ logP12Broken' = (logP12Broken \/ logSpanAlarmed)
    /\ logSpanAlarmed' = TRUE
    /\ UNCHANGED <<requested, spanInbox, roadVars, riverVars,
                   hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwRiverInbox, hwSpanPos,
                   envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSignalRedState, logP13Broken>>

\* Implements: T29 (Lowering -> Fault: Timeout / Alarm)
T29_SpanTimeoutLowering ==
    /\ spanCtrl = "Lowering"
    /\ spanTimer = TRUE
    /\ spanCtrl' = "Fault"
    /\ spanTimer' = FALSE
    /\ hwSpanInbox' = Append(hwSpanInbox, "Alarm")
    /\ logP12Broken' = (logP12Broken \/ logSpanAlarmed)
    /\ logSpanAlarmed' = TRUE
    /\ UNCHANGED <<requested, spanInbox, roadVars, riverVars,
                   hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwRiverInbox, hwSpanPos,
                   envVars,
                   logSpanPos, logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSignalRedState, logP13Broken>>

\* Implements: T30 in RiverHolds (internal: Request / requested = true)
T30a_SpanRequestRiverHolds ==
    /\ spanInbox /= <<>>
    /\ Head(spanInbox) = "Request"
    /\ spanCtrl = "RiverHolds"
    /\ spanInbox' = Tail(spanInbox)
    /\ requested' = TRUE
    /\ UNCHANGED <<spanCtrl, spanTimer, roadVars, riverVars, hwVars, envVars, logVars>>

\* Implements: T30 in Lowering (internal: Request / requested = true)
T30b_SpanRequestLowering ==
    /\ spanInbox /= <<>>
    /\ Head(spanInbox) = "Request"
    /\ spanCtrl = "Lowering"
    /\ spanInbox' = Tail(spanInbox)
    /\ requested' = TRUE
    /\ UNCHANGED <<spanCtrl, spanTimer, roadVars, riverVars, hwVars, envVars, logVars>>

\* Implements: D6, D14, C1 (in Fault, the span controller thread stays alive,
\* drains and logs every incoming message, and ignores it until stop)
SpanFaultIgnore ==
    /\ spanInbox /= <<>>
    /\ spanCtrl = "Fault"
    /\ LET m == Head(spanInbox) IN
       /\ spanInbox' = Tail(spanInbox)
       /\ logSpanPos' = IF m = "Raised" THEN "Raised"
                        ELSE IF m = "Down" THEN "Down"
                        ELSE logSpanPos
    /\ UNCHANGED <<spanCtrl, requested, spanTimer, roadVars, riverVars, hwVars, envVars,
                   logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logP12Broken, logSignalRedState, logP13Broken>>

\* Implements: D14 (unexpected span message outside Fault is ignored, and still logged)
SpanUnexpectedIgnore ==
    /\ spanInbox /= <<>>
    /\ spanCtrl /= "Fault"
    /\ LET m == Head(spanInbox) IN
       /\ \/ (m = "Request" /\ spanCtrl \in {"Revoking", "Raising"})
          \/ (m = "ReleaseRoad" /\ spanCtrl /= "Revoking")
          \/ (m = "ReleaseRiver" /\ spanCtrl /= "RiverHolds")
          \/ (m = "Raised" /\ spanCtrl /= "Raising")
          \/ (m = "Down" /\ spanCtrl /= "Lowering")
       /\ spanInbox' = Tail(spanInbox)
       /\ logSpanPos' = IF m = "Raised" THEN "Raised"
                        ELSE IF m = "Down" THEN "Down"
                        ELSE logSpanPos
    /\ UNCHANGED <<spanCtrl, requested, spanTimer, roadVars, riverVars, hwVars, envVars,
                   logRoadLight, logBarriersDown, logBarriersUp, logSpanClear,
                   logChannelOccupied, logBoatSignal, logMinOpenElapsed, logRoadAlarmed,
                   logSpanAlarmed, logP12Broken, logSignalRedState, logP13Broken>>

\*===========================================================================
\* HARDWARE THREADS (single-thread FIFO, SPEC.md section 3.1, ADR-0009, ADR-0011)
\*===========================================================================

HwRoadProcess ==
    /\ hwRoadInbox /= <<>>
    /\ LET cmd == Head(hwRoadInbox) IN
       /\ hwRoadInbox' = Tail(hwRoadInbox)
       /\ hwRoadLight' = IF cmd = "LightRed" THEN "Red"
                         ELSE IF cmd = "LightGreen" THEN "Green"
                         ELSE hwRoadLight
       /\ hwBarriers' = IF cmd = "BarriersDownCmd" THEN "Lowering"
                        ELSE IF cmd = "BarriersUpCmd" THEN "Raising"
                        ELSE hwBarriers
    /\ UNCHANGED <<roadVars, riverVars, spanVars,
                   hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox,
                   envVars, logVars>>

HwBarriersFinish ==
    /\ hwBarriers \in {"Lowering", "Raising"}
    /\ IF hwBarriers = "Lowering"
       THEN /\ hwBarriers' = "Down"
            /\ roadInbox' = Append(roadInbox, "BarriersDown")
       ELSE /\ hwBarriers' = "Up"
            /\ roadInbox' = Append(roadInbox, "BarriersUp")
    /\ UNCHANGED <<roadCtrl, clear, revoked, roadTimer, riverVars, spanVars,
                   hwRoadLight, hwRoadInbox, hwBoatSignal, hwRiverInbox, hwSpanPos, hwSpanInbox,
                   envVars, logVars>>

HwRiverProcess ==
    /\ hwRiverInbox /= <<>>
    /\ LET cmd == Head(hwRiverInbox) IN
       /\ hwRiverInbox' = Tail(hwRiverInbox)
       /\ IF cmd = "SignalGreen"
          THEN /\ hwBoatSignal' = "Green"
               /\ UNCHANGED riverInbox
          ELSE /\ hwBoatSignal' = "Red"
               /\ riverInbox' = Append(riverInbox, "SignalRed")
    /\ UNCHANGED <<roadVars, riverCtrl, waiting, confirmed, riverTimer, spanVars,
                   hwRoadLight, hwBarriers, hwRoadInbox, hwSpanPos, hwSpanInbox,
                   envVars, logVars>>

HwSpanProcess ==
    /\ hwSpanInbox /= <<>>
    /\ LET cmd == Head(hwSpanInbox) IN
       /\ hwSpanInbox' = Tail(hwSpanInbox)
       /\ hwSpanPos' = IF cmd = "MotorRaise" THEN "Raising"
                       ELSE IF cmd = "MotorLower" THEN "Lowering"
                       ELSE hwSpanPos
    /\ UNCHANGED <<roadVars, riverVars, spanVars,
                   hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwRiverInbox,
                   envVars, logVars>>

HwSpanFinish ==
    /\ hwSpanPos \in {"Raising", "Lowering"}
    /\ IF hwSpanPos = "Raising"
       THEN /\ hwSpanPos' = "Raised"
            /\ spanInbox' = Append(spanInbox, "Raised")
       ELSE /\ hwSpanPos' = "Down"
            /\ spanInbox' = Append(spanInbox, "Down")
    /\ UNCHANGED <<roadVars, riverVars, spanCtrl, requested, spanTimer,
                   hwRoadLight, hwBarriers, hwRoadInbox, hwBoatSignal, hwRiverInbox, hwSpanInbox,
                   envVars, logVars>>

\*===========================================================================
\* ENVIRONMENT: CARS AND BOATS (AS1, AS2, D17, ADR-0009, ADR-0011)
\*===========================================================================

\* Implements: AS1 (car Enter accepted only while road light is green; seen on span at once;
\* a losing Enter -> Stopped leaves hardware counts and controller inputs unchanged)
CarEnter ==
    /\ hwRoadLight = "Green"
    /\ spanCars < MaxCars
    /\ Len(roadInbox) < EnvRoadCap
    /\ spanCars' = spanCars + 1
    /\ roadInbox' = IF spanCars = 0 THEN Append(roadInbox, "SpanOccupied") ELSE roadInbox
    /\ UNCHANGED <<roadCtrl, clear, revoked, roadTimer, riverVars, spanVars,
                   hwVars, approachBoats, channelBoats, logVars>>

CarLeave ==
    /\ spanCars > 0
    /\ spanCars' = spanCars - 1
    /\ roadInbox' = IF spanCars = 1 THEN Append(roadInbox, "SpanClear") ELSE roadInbox
    /\ UNCHANGED <<roadCtrl, clear, revoked, roadTimer, riverVars, spanVars,
                   hwVars, approachBoats, channelBoats, logVars>>

BoatArrive ==
    /\ approachBoats + channelBoats < MaxBoats
    /\ Len(riverInbox) < EnvRiverCap
    /\ approachBoats' = approachBoats + 1
    /\ riverInbox' = IF approachBoats = 0 THEN Append(riverInbox, "ApproachOccupied") ELSE riverInbox
    /\ UNCHANGED <<roadVars, riverCtrl, waiting, confirmed, riverTimer, spanVars,
                   hwVars, spanCars, channelBoats, logVars>>

\* Implements: SPEC.md section 3.1 (boat TurnBack is valid regardless of the boat signal)
BoatTurnBack ==
    /\ approachBoats > 0
    /\ approachBoats' = approachBoats - 1
    /\ riverInbox' = IF approachBoats = 1 THEN Append(riverInbox, "ApproachClear") ELSE riverInbox
    /\ UNCHANGED <<roadVars, riverCtrl, waiting, confirmed, riverTimer, spanVars,
                   hwVars, spanCars, channelBoats, logVars>>

\* Implements: AS2, D17, ADR-0011 (boat Pass accepted only while signal is green;
\* leaves approach and enters channel in one step; a losing Pass -> Stopped is a stutter step)
BoatPass ==
    /\ approachBoats > 0
    /\ hwBoatSignal = "Green"
    /\ approachBoats' = approachBoats - 1
    /\ channelBoats' = channelBoats + 1
    /\ LET leaveApp == IF approachBoats = 1 THEN <<"ApproachClear">> ELSE <<>>
           enterCh  == IF channelBoats = 0 THEN <<"ChannelOccupied">> ELSE <<>>
       IN riverInbox' = riverInbox \o leaveApp \o enterCh
    /\ UNCHANGED <<roadVars, riverCtrl, waiting, confirmed, riverTimer, spanVars,
                   hwVars, spanCars, logVars>>

BoatLeave ==
    /\ channelBoats > 0
    /\ channelBoats' = channelBoats - 1
    /\ riverInbox' = IF channelBoats = 1 THEN Append(riverInbox, "ChannelClear") ELSE riverInbox
    /\ UNCHANGED <<roadVars, riverCtrl, waiting, confirmed, riverTimer, spanVars,
                   hwVars, spanCars, approachBoats, logVars>>

\* Latching stutter when a controller has faulted: allows TLC's built-in deadlock
\* check to verify deadlock-freedom strictly OUTSIDE latched Fault.
FaultStutter ==
    /\ Faulted
    /\ UNCHANGED vars

\*===========================================================================
\* NEXT-STATE RELATION AND FAIRNESS
\*===========================================================================
RoadRecv ==
    \/ T1_RoadSpanOccupied
    \/ T2_RoadSpanClear
    \/ T3_RoadRevokeOpen
    \/ T4_RoadBarriersDownClear
    \/ T5_RoadBarriersDownOccupied
    \/ T6_RoadSpanClearWaiting
    \/ T7_RoadGranted
    \/ T8_RoadBarriersUp
    \/ T31a_RoadRevokeClosed
    \/ T31b_RoadRevokeReopening
    \/ T31c_RoadRevokeMinOpen
    \/ RoadFaultIgnore
    \/ RoadUnexpectedIgnore

RoadMinOpenTimeout ==
    \/ T32_RoadMinOpenRevoked
    \/ T33_RoadMinOpenDone

RoadFaultTimeout ==
    \/ T26_RoadTimeoutClosing
    \/ T27_RoadTimeoutReopening

RiverRecv ==
    \/ T9_RiverApproachIdle
    \/ T10_RiverGranted
    \/ T11_RiverChannelOccupiedEntering
    \/ T12_T24_RiverChannelClearWaiting
    \/ T12_T25_RiverChannelClearIdle
    \/ T35_RiverChannelClearUnconfirmed
    \/ T36_RiverSignalRedPassing
    \/ T19_RiverChannelOccupiedConfirming
    \/ T20_T24_RiverSignalRedWaiting
    \/ T20_T25_RiverSignalRedIdle
    \/ T22_RiverApproachOccupied
    \/ T23_RiverApproachClear
    \/ RiverIgnore

SpanRecv ==
    \/ T13_SpanRequestRoadHolds
    \/ T14_SpanReleaseRoad
    \/ T15_SpanRaised
    \/ T16_SpanReleaseRiver
    \/ T17_SpanDownNotRequested
    \/ T34_SpanDownRequested
    \/ T30a_SpanRequestRiverHolds
    \/ T30b_SpanRequestLowering
    \/ SpanFaultIgnore
    \/ SpanUnexpectedIgnore

SpanFaultTimeout ==
    \/ T28_SpanTimeoutRaising
    \/ T29_SpanTimeoutLowering

Next ==
    \/ RoadRecv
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

Fairness ==
    /\ WF_vars(RoadRecv)
    /\ WF_vars(RoadMinOpenTimeout)
    /\ WF_vars(RiverRecv)
    /\ WF_vars(T18_RiverTimeoutGiveUp)
    /\ WF_vars(SpanRecv)
    /\ WF_vars(HwRoadProcess)
    /\ WF_vars(HwBarriersFinish)
    /\ WF_vars(HwRiverProcess)
    /\ WF_vars(HwSpanProcess)
    /\ WF_vars(HwSpanFinish)

Spec == Init /\ [][Next]_vars /\ Fairness

\*===========================================================================
\* TYPE AND SAFETY INVARIANTS
\*===========================================================================
TypeOK ==
    /\ roadCtrl \in {"Open", "Closing", "WaitingClear", "Closed", "Reopening", "MinOpen", "Fault"}
    /\ clear \in BOOLEAN
    /\ revoked \in BOOLEAN
    /\ roadTimer \in BOOLEAN
    /\ roadInbox \in Seq(RoadMsgs)
    /\ riverCtrl \in {"Idle", "Waiting", "Entering", "Passing", "Confirming"}
    /\ waiting \in BOOLEAN
    /\ confirmed \in BOOLEAN
    /\ riverTimer \in BOOLEAN
    /\ riverInbox \in Seq(RiverMsgs)
    /\ spanCtrl \in {"RoadHolds", "Revoking", "Raising", "RiverHolds", "Lowering", "Fault"}
    /\ requested \in BOOLEAN
    /\ spanTimer \in BOOLEAN
    /\ spanInbox \in Seq(SpanMsgs)
    /\ hwRoadLight \in {"Green", "Red"}
    /\ hwBarriers \in {"Up", "Lowering", "Down", "Raising"}
    /\ hwRoadInbox \in Seq(HwRoadMsgs)
    /\ hwBoatSignal \in {"Red", "Green"}
    /\ hwRiverInbox \in Seq(HwRiverMsgs)
    /\ hwSpanPos \in {"Down", "Raising", "Raised", "Lowering"}
    /\ hwSpanInbox \in Seq(HwSpanMsgs)
    /\ spanCars \in 0..MaxCars
    /\ approachBoats \in 0..MaxBoats
    /\ channelBoats \in 0..MaxBoats

\* Verifies: P1 (log-level)
\* Whenever logged span position is not Down, road light is Red, barriers are
\* confirmed down with no Barriers(Up) since, and span is clear of cars.
Inv_P1 ==
    (logSpanPos /= "Down") =>
        (logRoadLight = "Red" /\ logBarriersDown /\ logSpanClear)

\* Verifies: P2 (log-level)
\* Whenever the channel is occupied, the span's position is raised.
Inv_P2 ==
    logChannelOccupied => (logSpanPos = "Raised")

\* Verifies: P3 (log-level)
\* The boat signal is green only while the span is raised.
Inv_P3 ==
    (logBoatSignal = "Green") => (logSpanPos = "Raised")

\* Verifies: P9 (structural untimed safety)
\* No Out(Road, Light(Red)) occurs before the ROAD_MIN_OPEN timer has elapsed
\* since the previous Out(Road, Light(Green)).
Inv_P9_Structure ==
    /\ (logRoadLight = "Red") => logMinOpenElapsed
    /\ (roadCtrl = "MinOpen") => (logRoadLight = "Green" /\ roadTimer)

\* Verifies: P12 (log-level)
\* A fault latches and keeps the span: after Alarm, that controller sends nothing more.
Inv_P12 ==
    /\ ~logP12Broken
    /\ logRoadAlarmed => (roadCtrl = "Fault")
    /\ logSpanAlarmed => (spanCtrl = "Fault")

\* Verifies: P13 (log-level, ADR-0011)
\* Every Out(River, Release) follows an In(River, SignalRed) after an Out(River, Signal(Red))
\* since the last Out(River, Signal(Green)) or Out(River, Release).
Inv_P13 ==
    ~logP13Broken

\* Verifies: P14 (log-level, ADR-0012 / Q17)
\* Road light is green only while barriers are confirmed up (closes D13 gap).
Inv_P14 ==
    (logRoadLight = "Green") => logBarriersUp

\* Physical bridge safety invariants (end-to-end across FIFO hardware + environment)
Inv_Phys_P1 ==
    (hwSpanPos /= "Down") =>
        (hwRoadLight = "Red" /\ hwBarriers = "Down" /\ spanCars = 0)

Inv_Phys_P2 ==
    (hwSpanPos /= "Raised") => (channelBoats = 0)

Inv_Phys_P3 ==
    (hwBoatSignal = "Green") => (hwSpanPos = "Raised")

Inv_Phys_P14 ==
    (hwRoadLight = "Green") => (hwBarriers = "Up")

\* Protocol well-formedness: timers only run in their designated states (D15)
Inv_Timers ==
    /\ roadTimer <=> (roadCtrl \in {"Closing", "Reopening", "MinOpen"})
    /\ riverTimer <=> (riverCtrl = "Entering")
    /\ spanTimer <=> (spanCtrl \in {"Raising", "Lowering"})

\* Verifies: C1 (bounded inbox capacity)
\* All six bounded inboxes stay within QueueCap (>= 16, matching airlock's QUEUE = 16;
\* transitions T3/T32, T24, and T34 enqueue 2 messages to one peer in one step,
\* so capacity 1 could deadlock cyclic pairs).
Inv_QueueBounds ==
    /\ Len(roadInbox) <= QueueCap
    /\ Len(riverInbox) <= QueueCap
    /\ Len(spanInbox) <= QueueCap
    /\ Len(hwRoadInbox) <= QueueCap
    /\ Len(hwRiverInbox) <= QueueCap
    /\ Len(hwSpanInbox) <= QueueCap

\*===========================================================================
\* TEMPORAL LIVENESS & LATCHING PROPERTIES
\*===========================================================================

\* Verifies: P12 (latching across steps)
Prop_FaultLatches ==
    /\ [][logRoadAlarmed => logRoadAlarmed']_vars
    /\ [][logSpanAlarmed => logSpanAlarmed']_vars

\* Verifies: boat liveness (P4 / P8 untimed)
\* Every waiting boat at the approach eventually gets green, unless it turns back,
\* a fault occurs, or a car/boat stays forever on the span/in the channel.
Prop_WaitingBoatGetsGreen ==
    ([]<>(spanCars = 0) /\ []<>(channelBoats = 0)) =>
        ((approachBoats > 0 /\ hwBoatSignal = "Red") ~>
            (hwBoatSignal = "Green" \/ approachBoats = 0 \/ Faulted))

\* Verifies: river request liveness
\* Once the river has requested the span, the boat signal eventually turns green
\* (even if the boat turned back), unless faulted or a car/boat stays forever.
Prop_RiverRequestServed ==
    ([]<>(spanCars = 0) /\ []<>(channelBoats = 0)) =>
        ((riverCtrl = "Waiting") ~> (hwBoatSignal = "Green" \/ Faulted))

\* Verifies: road reopening liveness (P5 / P6 / P9 untimed)
\* Whenever the road light is red, it eventually turns green again, unless
\* faulted or a car/boat stays forever.
Prop_RoadReopens ==
    ([]<>(spanCars = 0) /\ []<>(channelBoats = 0)) =>
        ((hwRoadLight = "Red") ~> (hwRoadLight = "Green" \/ Faulted))

=============================================================================
