package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import liftbridge.Messages.Light;
import liftbridge.Messages.RiverIn;
import liftbridge.Messages.RiverOut;
import liftbridge.RiverController.Decision;
import liftbridge.RiverController.Mode;
import liftbridge.RiverController.State;
import org.junit.jupiter.api.Test;

/**
 * Deterministic unit tests for {@link RiverController#onInput} (M2; TEST.md, Criterion 1).
 *
 * <p>Verifies: T12, T18, T20, T25, T35, T36, E1, P13, D5, D16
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

        assertReleasesToIdle(RiverController.onInput(
                afterSignalRed.next(), RiverIn.ChannelClear, Timing.SPEC));
    }

    // Verifies: T18, E1, D16
    @Test
    void t18TimeoutInEnteringTurnsSignalRedAndEntersConfirming() {
        for (boolean waiting : List.of(false, true)) {
            State entering = State.INITIAL.withMode(Mode.Entering).withWaiting(waiting);
            Decision decision = RiverController.onInput(
                    entering, RiverIn.Timeout, Timing.SPEC);
            assertEquals(
                    entering.withMode(Mode.Confirming).withConfirmed(false),
                    decision.next());
            assertEquals(List.of(new RiverOut.Signal(Light.Red)), decision.outputs());
        }
    }

    // Verifies: T20, T25, E1, P13, D16
    @Test
    void t20AndT25SignalRedInConfirmingReleasesToIdleWhenNoBoatWaits() {
        State confirmingNoBoat = State.INITIAL.withMode(Mode.Confirming).withConfirmed(false);
        assertReleasesToIdle(RiverController.onInput(
                confirmingNoBoat, RiverIn.SignalRed, Timing.SPEC));
    }

    // Verifies: T20, T25, T35, P13
    @Test
    void t35FollowedByT20ReleasesSpanAfterLateSignalRed() {
        Decision afterChannelClear = RiverController.onInput(
                State.INITIAL.withMode(Mode.Passing).withConfirmed(false),
                RiverIn.ChannelClear,
                Timing.SPEC);
        assertTrue(afterChannelClear.outputs().isEmpty());

        assertReleasesToIdle(RiverController.onInput(
                afterChannelClear.next(), RiverIn.SignalRed, Timing.SPEC));
    }

    private static void assertReleasesToIdle(Decision decision) {
        assertEquals(State.INITIAL, decision.next());
        assertEquals(List.of(new RiverOut.Release()), decision.outputs());
    }
}
