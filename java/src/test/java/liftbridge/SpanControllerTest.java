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
 * <p>Verifies: T17, T30, T34, A2, P5, P8, D3, D5, D14, D18, D19, D20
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
}
