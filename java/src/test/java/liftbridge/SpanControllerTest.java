package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import liftbridge.Messages.Side;
import liftbridge.Messages.SpanIn;
import liftbridge.Messages.SpanOut;
import liftbridge.SpanController.Decision;
import liftbridge.SpanController.Mode;
import liftbridge.SpanController.State;
import org.junit.jupiter.api.Test;

/**
 * Deterministic unit tests for {@link SpanController#onInput} (M3; TEST.md, Criteria 1 and 4).
 *
 * <p>Verifies: T17, T28, T29, T30, T34, A2, E3, X9, P4, P5, P8, P11, P12, D3, D5, D6, D14, D18,
 * D19, D20
 */
class SpanControllerTest {
    // Verifies: T30, A2, P8, D14, D18
    @Test
    void t30RequestInRiverHoldsAndLoweringSetsRequestedWithoutOutputs() {
        for (Mode mode : List.of(Mode.RiverHolds, Mode.Lowering)) {
            State before = State.INITIAL.withMode(mode).withRequested(false);
            Decision decision = SpanController.onInput(before, new SpanIn.Request(), Timing.SPEC);
            assertEquals(
                    before.withRequested(true),
                    decision.next(),
                    "T30 should set requested=true in " + mode);
            assertTrue(decision.outputs().isEmpty(), "T30 should emit nothing in " + mode);
        }

        for (Mode mode : List.of(Mode.Revoking, Mode.Raising)) {
            State before = State.INITIAL.withMode(mode).withRequested(false);
            Decision decision = SpanController.onInput(before, new SpanIn.Request(), Timing.SPEC);
            assertEquals(before, decision.next(), "Request should be ignored in " + mode);
            assertTrue(decision.outputs().isEmpty());
        }
    }

    // Verifies: T34, A2, P8, D3, D18, D19, D20
    @Test
    void t34DownWhenRequestedTransitionsToRevokingAndEmitsRevokeBeforeGranted() {
        State loweringRequested = State.INITIAL.withMode(Mode.Lowering).withRequested(true);
        Decision decision = SpanController.onInput(
                loweringRequested, new SpanIn.Down(), Timing.SPEC);
        assertEquals(loweringRequested.withMode(Mode.Revoking).withRequested(false), decision.next());
        assertEquals(
                List.of(
                        new SpanOut.StopTimer(),
                        new SpanOut.Revoke(),
                        new SpanOut.Granted(Side.Road)),
                decision.outputs());
    }

    // Verifies: T17, P5, D3, D19
    @Test
    void t17DownWhenNotRequestedTransitionsToRoadHolds() {
        State loweringNotRequested = State.INITIAL.withMode(Mode.Lowering).withRequested(false);
        Decision decision = SpanController.onInput(
                loweringNotRequested, new SpanIn.Down(), Timing.SPEC);
        assertEquals(loweringNotRequested.withMode(Mode.RoadHolds), decision.next());
        assertEquals(
                List.of(
                        new SpanOut.StopTimer(),
                        new SpanOut.Granted(Side.Road)),
                decision.outputs());
    }

    // Verifies: T28, E3, P4, P11, P12, D6, D19
    @Test
    void t28TimeoutInRaisingEntersFaultAndEmitsAlarmWithoutStopTimer() {
        State raising = State.INITIAL.withMode(Mode.Raising).withRequested(false);
        Decision decision = SpanController.onInput(raising, new SpanIn.Timeout(), Timing.SPEC);
        assertEquals(raising.withMode(Mode.Fault), decision.next());
        assertEquals(List.of(new SpanOut.Alarm()), decision.outputs());
    }

    // Verifies: T29, E3, P5, P8, P11, P12, D6, D19
    @Test
    void t29TimeoutInLoweringEntersFaultAndEmitsAlarmWithoutStopTimer() {
        State loweringRequested = State.INITIAL.withMode(Mode.Lowering).withRequested(true);
        Decision decision = SpanController.onInput(
                loweringRequested, new SpanIn.Timeout(), Timing.SPEC);
        assertEquals(loweringRequested.withMode(Mode.Fault), decision.next());
        assertEquals(List.of(new SpanOut.Alarm()), decision.outputs());
    }

    // Verifies: P11, P12, D6, D14, X9
    @Test
    void faultIgnoresEverySpanInput() {
        List<SpanIn> allInputs = List.of(
                new SpanIn.Request(),
                new SpanIn.Release(Side.Road),
                new SpanIn.Release(Side.River),
                new SpanIn.Raised(),
                new SpanIn.Down(),
                new SpanIn.Timeout());
        List<State> faultStates = List.of(
                State.INITIAL.withMode(Mode.Fault).withRequested(false),
                State.INITIAL.withMode(Mode.Fault).withRequested(true));
        for (State fault : faultStates) {
            for (SpanIn input : allInputs) {
                Decision decision = SpanController.onInput(fault, input, Timing.SPEC);
                assertEquals(fault, decision.next(), "Fault should ignore " + input);
                assertTrue(decision.outputs().isEmpty(), "Fault should emit nothing on " + input);
            }
        }
    }
}
