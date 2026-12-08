package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import liftbridge.Messages.Barriers;
import liftbridge.Messages.Light;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.RoadOut;
import liftbridge.RoadController.Decision;
import liftbridge.RoadController.Mode;
import liftbridge.RoadController.State;
import org.junit.jupiter.api.Test;

/**
 * Deterministic unit tests for {@link RoadController#onInput} (M1; TEST.md, Criteria 1 and 4).
 *
 * <p>Verifies: T1, T2, T3, T4, T5, T6, T8, T31, T32, T33, A1, A2, P1, P8, P9, P14,
 * D5, D11, D13, D14, D18, D19
 */
class RoadControllerTest {
    // Verifies: T5, A1, P1, D11
    @Test
    void t5BarriersDownWhileOccupiedEntersWaitingClearAndStopsTimer() {
        State closingOccupied = new State(Mode.Closing, false, false);
        Decision decision = RoadController.onInput(closingOccupied, RoadIn.BarriersDown, Timing.SPEC);
        assertEquals(new State(Mode.WaitingClear, false, false), decision.next());
        assertEquals(List.of(new RoadOut.StopTimer()), decision.outputs());
    }

    // Verifies: T6, A1, P1, D11
    @Test
    void t6SpanClearInWaitingClearReleasesSpanAndEntersClosed() {
        State waitingClear = new State(Mode.WaitingClear, false, false);
        Decision closed = RoadController.onInput(waitingClear, RoadIn.SpanClear, Timing.SPEC);
        assertEquals(new State(Mode.Closed, true, false), closed.next());
        assertEquals(List.of(new RoadOut.Release()), closed.outputs());
    }

    // Verifies: T2, T4, P1, D11
    @Test
    void t2ThenT4CarLeavingDuringClosingAllowsImmediateReleaseOnBarriersDown() {
        State closingOccupied = new State(Mode.Closing, false, false);
        Decision cleared = RoadController.onInput(closingOccupied, RoadIn.SpanClear, Timing.SPEC);
        assertEquals(new State(Mode.Closing, true, false), cleared.next());
        assertTrue(cleared.outputs().isEmpty());

        Decision closed = RoadController.onInput(cleared.next(), RoadIn.BarriersDown, Timing.SPEC);
        assertEquals(new State(Mode.Closed, true, false), closed.next());
        assertEquals(List.of(new RoadOut.StopTimer(), new RoadOut.Release()), closed.outputs());
    }

    // Verifies: T1, T2, D11
    @Test
    void t1AndT2UpdateClearInEveryStateExceptWaitingClearAndFault() {
        List<Mode> activeModes = List.of(
                Mode.Open, Mode.Closing, Mode.Closed, Mode.Reopening, Mode.MinOpen);
        for (Mode mode : activeModes) {
            State clearState = new State(mode, true, false);
            Decision occupied = RoadController.onInput(clearState, RoadIn.SpanOccupied, Timing.SPEC);
            assertEquals(new State(mode, false, false), occupied.next());
            assertTrue(occupied.outputs().isEmpty());

            Decision cleared = RoadController.onInput(occupied.next(), RoadIn.SpanClear, Timing.SPEC);
            assertEquals(new State(mode, true, false), cleared.next());
            assertTrue(cleared.outputs().isEmpty());
        }
    }

    // Verifies: D14
    @Test
    void waitingClearIgnoresAllMessagesExceptSpanClear() {
        State waitingClear = new State(Mode.WaitingClear, false, false);
        List<RoadIn> ignored = List.of(
                RoadIn.SpanOccupied,
                RoadIn.BarriersDown,
                RoadIn.BarriersUp,
                RoadIn.Revoke,
                RoadIn.Granted,
                RoadIn.Timeout);
        for (RoadIn input : ignored) {
            Decision decision = RoadController.onInput(waitingClear, input, Timing.SPEC);
            assertEquals(waitingClear, decision.next(), "WaitingClear should ignore " + input);
            assertTrue(decision.outputs().isEmpty(), "WaitingClear should emit nothing on " + input);
        }
    }

    // Verifies: T3, T8, P14, D13
    @Test
    void t3AndT8PreserveRoadLightAndBarrierOrderForP14() {
        Decision closing = RoadController.onInput(State.INITIAL, RoadIn.Revoke, Timing.SPEC);
        assertEquals(new State(Mode.Closing, true, false), closing.next());
        assertEquals(
                List.of(
                        new RoadOut.Light(Light.Red),
                        new RoadOut.Barriers(Barriers.Down),
                        new RoadOut.StartTimer(Timing.SPEC.barrierTime())),
                closing.outputs());

        State reopening = new State(Mode.Reopening, true, false);
        Decision minOpen = RoadController.onInput(reopening, RoadIn.BarriersUp, Timing.SPEC);
        assertEquals(new State(Mode.MinOpen, true, false), minOpen.next());
        assertEquals(
                List.of(
                        new RoadOut.StopTimer(),
                        new RoadOut.Light(Light.Green),
                        new RoadOut.StartTimer(Timing.SPEC.roadMinOpen())),
                minOpen.outputs());
    }

    // Verifies: T31, A2, P8, P9, D14, D18
    @Test
    void t31RevokeInClosedReopeningAndMinOpenSetsRevokedWithoutOutputs() {
        List<Mode> keepRevokeModes = List.of(Mode.Closed, Mode.Reopening, Mode.MinOpen);
        for (Mode mode : keepRevokeModes) {
            State before = new State(mode, true, false);
            Decision decision = RoadController.onInput(before, RoadIn.Revoke, Timing.SPEC);
            assertEquals(
                    new State(mode, true, true),
                    decision.next(),
                    "T31 should set revoked=true in " + mode);
            assertTrue(decision.outputs().isEmpty(), "T31 should emit nothing in " + mode);
        }

        State closing = new State(Mode.Closing, true, false);
        Decision closingIgnored = RoadController.onInput(closing, RoadIn.Revoke, Timing.SPEC);
        assertEquals(closing, closingIgnored.next());
        assertTrue(closingIgnored.outputs().isEmpty());
    }

    // Verifies: T32, A2, P8, P9, P14, D11, D18, D19
    @Test
    void t32TimeoutInMinOpenWhenRevokedClosesRoadAndClearsRevoked() {
        State minOpenRevoked = new State(Mode.MinOpen, false, true);
        Decision decision = RoadController.onInput(minOpenRevoked, RoadIn.Timeout, Timing.SPEC);
        assertEquals(new State(Mode.Closing, false, false), decision.next());
        assertEquals(
                List.of(
                        new RoadOut.Light(Light.Red),
                        new RoadOut.Barriers(Barriers.Down),
                        new RoadOut.StartTimer(Timing.SPEC.barrierTime())),
                decision.outputs());
    }

    // Verifies: T33, P9, D18
    @Test
    void t33TimeoutInMinOpenWhenNotRevokedTransitionsToOpen() {
        State minOpenNotRevoked = new State(Mode.MinOpen, false, false);
        Decision decision = RoadController.onInput(minOpenNotRevoked, RoadIn.Timeout, Timing.SPEC);
        assertEquals(new State(Mode.Open, false, false), decision.next());
        assertTrue(decision.outputs().isEmpty());
    }
}
