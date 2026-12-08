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
 * <p>Verifies: T12, T25, T35, T36, P13, D5, D18
 */
class RiverControllerTest {
    // Verifies: T35, P13
    @Test
    void t35ChannelClearBeforeSignalRedEntersConfirmingWithoutReleasing() {
        State unconfirmedNoBoat = new State(Mode.Passing, false, false);
        Decision decisionNoBoat = RiverController.onInput(
                unconfirmedNoBoat, RiverIn.ChannelClear, Timing.SPEC);
        assertEquals(new State(Mode.Confirming, false, false), decisionNoBoat.next());
        assertTrue(decisionNoBoat.outputs().isEmpty());

        State unconfirmedBoatWaiting = new State(Mode.Passing, true, false);
        Decision decisionBoatWaiting = RiverController.onInput(
                unconfirmedBoatWaiting, RiverIn.ChannelClear, Timing.SPEC);
        assertEquals(new State(Mode.Confirming, true, false), decisionBoatWaiting.next());
        assertTrue(decisionBoatWaiting.outputs().isEmpty());
    }

    // Verifies: T36, T12, T25, P13, D18
    @Test
    void t36AndT12T25SignalRedThenChannelClearReleasesToIdle() {
        State passingUnconfirmed = new State(Mode.Passing, false, false);
        Decision confirmed = RiverController.onInput(
                passingUnconfirmed, RiverIn.SignalRed, Timing.SPEC);
        assertEquals(new State(Mode.Passing, false, true), confirmed.next());
        assertTrue(confirmed.outputs().isEmpty());

        Decision released = RiverController.onInput(
                confirmed.next(), RiverIn.ChannelClear, Timing.SPEC);
        assertEquals(new State(Mode.Idle, false, true), released.next());
        assertEquals(List.of(new RiverOut.Release()), released.outputs());
    }
}
