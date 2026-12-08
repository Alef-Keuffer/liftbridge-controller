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
 * <p>Verifies: T1, T2, T3, T4, T5, T6, T7, T8, T26, T27, T31, T32, T33, A1, A2, E2,
 * X9, P1, P3, P4, P5, P8, P9, P11, P12, P14, D5, D6, D11, D13, D14, D18, D19
 */
class RoadControllerTest {
    // Verifies: T5, A1, P1, D11
    @Test
    void t5BarriersDownWhileOccupiedEntersWaitingClearAndStopsTimer() {
        State closingOccupied = State.INITIAL.withMode(Mode.Closing).withClear(false);
        Decision decision = RoadController.onInput(closingOccupied, RoadIn.BarriersDown, Timing.SPEC);
        assertEquals(closingOccupied.withMode(Mode.WaitingClear), decision.next());
        assertEquals(List.of(new RoadOut.StopTimer()), decision.outputs());
    }

    // Verifies: T6, A1, P1, D11
    @Test
    void t6SpanClearInWaitingClearReleasesSpanAndEntersClosed() {
        State waitingClear = State.INITIAL.withMode(Mode.WaitingClear).withClear(false);
        Decision closed = RoadController.onInput(waitingClear, RoadIn.SpanClear, Timing.SPEC);
        assertEquals(waitingClear.withMode(Mode.Closed).withClear(true), closed.next());
        assertEquals(List.of(new RoadOut.Release()), closed.outputs());
    }

    // Verifies: T2, T4, P1, D11
    @Test
    void t2ThenT4CarLeavingDuringClosingAllowsImmediateReleaseOnBarriersDown() {
        State closingOccupied = State.INITIAL.withMode(Mode.Closing).withClear(false);
        Decision cleared = RoadController.onInput(closingOccupied, RoadIn.SpanClear, Timing.SPEC);
        assertEquals(closingOccupied.withClear(true), cleared.next());
        assertTrue(cleared.outputs().isEmpty());

        Decision closed = RoadController.onInput(cleared.next(), RoadIn.BarriersDown, Timing.SPEC);
        assertEquals(cleared.next().withMode(Mode.Closed), closed.next());
        assertEquals(List.of(new RoadOut.StopTimer(), new RoadOut.Release()), closed.outputs());
    }

    // Verifies: T1, T2, D11
    @Test
    void t1AndT2UpdateClearInEveryStateExceptWaitingClearAndFault() {
        List<Mode> activeModes = List.of(
                Mode.Open, Mode.Closing, Mode.Closed, Mode.Reopening, Mode.MinOpen);
        for (Mode mode : activeModes) {
            State clearState = State.INITIAL.withMode(mode).withClear(true);
            Decision occupied = RoadController.onInput(clearState, RoadIn.SpanOccupied, Timing.SPEC);
            assertEquals(clearState.withClear(false), occupied.next());
            assertTrue(occupied.outputs().isEmpty());

            Decision cleared = RoadController.onInput(occupied.next(), RoadIn.SpanClear, Timing.SPEC);
            assertEquals(clearState, cleared.next());
            assertTrue(cleared.outputs().isEmpty());
        }
    }

    // Verifies: D14
    @Test
    void waitingClearIgnoresAllMessagesExceptSpanClear() {
        State waitingClear = State.INITIAL.withMode(Mode.WaitingClear).withClear(false);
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
        assertEquals(State.INITIAL.withMode(Mode.Closing), closing.next());
        assertEquals(
                List.of(
                        new RoadOut.Light(Light.Red),
                        new RoadOut.Barriers(Barriers.Down),
                        new RoadOut.StartTimer(Timing.SPEC.barrierTime())),
                closing.outputs());

        State reopening = State.INITIAL.withMode(Mode.Reopening);
        Decision minOpen = RoadController.onInput(reopening, RoadIn.BarriersUp, Timing.SPEC);
        assertEquals(reopening.withMode(Mode.MinOpen), minOpen.next());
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
            State before = State.INITIAL.withMode(mode).withRevoked(false);
            Decision decision = RoadController.onInput(before, RoadIn.Revoke, Timing.SPEC);
            assertEquals(
                    before.withRevoked(true),
                    decision.next(),
                    "T31 should set revoked=true in " + mode);
            assertTrue(decision.outputs().isEmpty(), "T31 should emit nothing in " + mode);
        }

        State closing = State.INITIAL.withMode(Mode.Closing);
        Decision closingIgnored = RoadController.onInput(closing, RoadIn.Revoke, Timing.SPEC);
        assertEquals(closing, closingIgnored.next());
        assertTrue(closingIgnored.outputs().isEmpty());
    }

    // Verifies: T32, A2, P8, P9, P14, D11, D18, D19
    @Test
    void t32TimeoutInMinOpenWhenRevokedClosesRoadAndClearsRevoked() {
        State minOpenRevoked = State.INITIAL
                .withMode(Mode.MinOpen)
                .withClear(false)
                .withRevoked(true);
        Decision decision = RoadController.onInput(minOpenRevoked, RoadIn.Timeout, Timing.SPEC);
        assertEquals(minOpenRevoked.withMode(Mode.Closing).withRevoked(false), decision.next());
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
        State minOpenNotRevoked = State.INITIAL
                .withMode(Mode.MinOpen)
                .withClear(false)
                .withRevoked(false);
        Decision decision = RoadController.onInput(minOpenNotRevoked, RoadIn.Timeout, Timing.SPEC);
        assertEquals(minOpenNotRevoked.withMode(Mode.Open), decision.next());
        assertTrue(decision.outputs().isEmpty());
    }

    // Verifies: T26, E2, P4, P11, P12, D6, D19
    @Test
    void t26TimeoutInClosingEntersFaultAndEmitsAlarmWithoutStopTimer() {
        State closingOccupied = State.INITIAL
                .withMode(Mode.Closing)
                .withClear(false)
                .withRevoked(false);
        Decision decision = RoadController.onInput(closingOccupied, RoadIn.Timeout, Timing.SPEC);
        assertEquals(closingOccupied.withMode(Mode.Fault), decision.next());
        assertEquals(List.of(new RoadOut.Alarm()), decision.outputs());
    }

    // Verifies: T27, E2, P5, P8, P11, P12, D6, D19
    @Test
    void t27TimeoutInReopeningEntersFaultAndEmitsAlarmWithoutStopTimer() {
        State reopeningRevoked = State.INITIAL
                .withMode(Mode.Reopening)
                .withClear(true)
                .withRevoked(true);
        Decision decision = RoadController.onInput(reopeningRevoked, RoadIn.Timeout, Timing.SPEC);
        assertEquals(reopeningRevoked.withMode(Mode.Fault), decision.next());
        assertEquals(List.of(new RoadOut.Alarm()), decision.outputs());
    }

    // Verifies: T7, J2, P3, P5, D3, D13, D19
    @Test
    void t7GrantedInClosedRaisesBarriersAndStartsTimer() {
        State closed = new State(Mode.Closed, true, true);
        Decision decision = RoadController.onInput(closed, RoadIn.Granted, Timing.SPEC);
        assertEquals(new State(Mode.Reopening, true, true), decision.next());
        assertEquals(
                List.of(
                        new RoadOut.Barriers(Barriers.Up),
                        new RoadOut.StartTimer(Timing.SPEC.barrierTime())),
                decision.outputs());
    }

    // Verifies: D14
    @Test
    void sneakPathsAreIgnoredAcrossAllNonFaultStates() {
        assertIgnored(
                new State(Mode.Open, true, false),
                List.of(RoadIn.BarriersDown, RoadIn.BarriersUp, RoadIn.Granted, RoadIn.Timeout));
        assertIgnored(
                new State(Mode.Closing, true, false),
                List.of(RoadIn.BarriersUp, RoadIn.Revoke, RoadIn.Granted));
        assertIgnored(
                new State(Mode.Closed, true, false),
                List.of(RoadIn.BarriersDown, RoadIn.BarriersUp, RoadIn.Timeout));
        assertIgnored(
                new State(Mode.Reopening, true, false),
                List.of(RoadIn.BarriersDown, RoadIn.Granted));
        assertIgnored(
                new State(Mode.MinOpen, true, false),
                List.of(RoadIn.BarriersDown, RoadIn.BarriersUp, RoadIn.Granted));
    }

    private static void assertIgnored(State state, List<RoadIn> ignoredInputs) {
        for (RoadIn input : ignoredInputs) {
            Decision decision = RoadController.onInput(state, input, Timing.SPEC);
            assertEquals(state, decision.next(), state.mode() + " should ignore " + input);
            assertTrue(
                    decision.outputs().isEmpty(),
                    state.mode() + " should emit nothing on " + input);
        }
    }

    // Verifies: P11, P12, D6, D14, X9
    @Test
    void faultIgnoresEveryRoadInput() {
        List<State> faultStates = List.of(
                State.INITIAL.withMode(Mode.Fault).withClear(false).withRevoked(false),
                State.INITIAL.withMode(Mode.Fault).withClear(true).withRevoked(true));
        for (State fault : faultStates) {
            for (RoadIn input : RoadIn.values()) {
                Decision decision = RoadController.onInput(fault, input, Timing.SPEC);
                assertEquals(fault, decision.next(), "Fault should ignore " + input);
                assertTrue(decision.outputs().isEmpty(), "Fault should emit nothing on " + input);
            }
        }
    }
}
