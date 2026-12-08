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
 * <p>Verifies: T1, T2, T3, T4, T5, T6, T8, A1, A3, AS4, C8, P1, P14, D5, D11, D13, D14, D21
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

    // Verifies: T5, T6, A1, AS4, C8, P1, D11, D21
    @Test
    void t6SpanClearInWaitingClearReleasesSpanAndEntersClosed() {
        State closingOccupied = new State(Mode.Closing, false, false);
        Decision waitingClear = RoadController.onInput(
                closingOccupied, RoadIn.BarriersDown, Timing.SPEC);
        assertEquals(new State(Mode.WaitingClear, false, false), waitingClear.next());
        assertEquals(List.of(new RoadOut.StopTimer()), waitingClear.outputs());

        Decision closed = RoadController.onInput(waitingClear.next(), RoadIn.SpanClear, Timing.SPEC);
        assertEquals(new State(Mode.Closed, true, false), closed.next());
        assertEquals(List.of(new RoadOut.Release()), closed.outputs());
    }

    // Verifies: T2, T4, C8, P1, D11, D21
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
}
