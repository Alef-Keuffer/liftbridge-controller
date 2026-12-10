package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import liftbridge.Messages.RiverIn;
import liftbridge.Messages.RiverOut;
import liftbridge.RiverController.Decision;
import liftbridge.RiverController.Mode;
import liftbridge.RiverController.State;
import org.junit.jupiter.api.Test;

/**
 * Deterministic unit tests for {@link RiverController#onInput} (M2; TEST.md, Criterion 1).
 *
 * <p>Verifies: T12, T25, T35, T36, P13, D5
 */
class RiverControllerTest {
    // Verifies: T35, P13
    @Test
    void t35ChannelClearBeforeSignalRedEntersConfirmingWithoutReleasing() {
        State unconfirmedNoBoat = State.INITIAL.withMode(Mode.Passing).withConfirmed(false);
        Decision decisionNoBoat = RiverController.onInput(
                unconfirmedNoBoat, RiverIn.ChannelClear, Timing.SPEC);
        assertEquals(unconfirmedNoBoat.withMode(Mode.Confirming), decisionNoBoat.next());
        assertTrue(decisionNoBoat.outputs().isEmpty());

        State unconfirmedBoatWaiting = unconfirmedNoBoat.withWaiting(true);
        Decision decisionBoatWaiting = RiverController.onInput(
                unconfirmedBoatWaiting, RiverIn.ChannelClear, Timing.SPEC);
        assertEquals(unconfirmedBoatWaiting.withMode(Mode.Confirming), decisionBoatWaiting.next());
        assertTrue(decisionBoatWaiting.outputs().isEmpty());
    }

    // Verifies: T36, T12, T25, P13
    @Test
    void t36AndT12T25SignalRedThenChannelClearReleasesToIdle() {
        State passingUnconfirmed = State.INITIAL.withMode(Mode.Passing).withConfirmed(false);
        Decision afterSignalRed = RiverController.onInput(
                passingUnconfirmed, RiverIn.SignalRed, Timing.SPEC);
        assertEquals(passingUnconfirmed.withConfirmed(true), afterSignalRed.next());
        assertTrue(afterSignalRed.outputs().isEmpty());

        Decision released = RiverController.onInput(
                afterSignalRed.next(), RiverIn.ChannelClear, Timing.SPEC);
        assertEquals(State.INITIAL, released.next());
        assertEquals(List.of(new RiverOut.Release()), released.outputs());
    }
}
