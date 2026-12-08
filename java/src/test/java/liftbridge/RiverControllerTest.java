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
 * <p>Verifies: T12, T18, T20, T25, T35, T36, E1, P6, P13, D5, D16, D18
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

    // Verifies: T18, E1, P6, D16
    @Test
    void t18TimeoutInEnteringTurnsSignalRedAndEntersConfirming() {
        State enteringNoBoat = new State(Mode.Entering, false, true);
        Decision decisionNoBoat = RiverController.onInput(
                enteringNoBoat, RiverIn.Timeout, Timing.SPEC);
        assertEquals(new State(Mode.Confirming, false, false), decisionNoBoat.next());
        assertEquals(List.of(new RiverOut.Signal(Light.Red)), decisionNoBoat.outputs());

        State enteringBoatWaiting = new State(Mode.Entering, true, true);
        Decision decisionBoatWaiting = RiverController.onInput(
                enteringBoatWaiting, RiverIn.Timeout, Timing.SPEC);
        assertEquals(new State(Mode.Confirming, true, false), decisionBoatWaiting.next());
        assertEquals(List.of(new RiverOut.Signal(Light.Red)), decisionBoatWaiting.outputs());
    }

    // Verifies: T20, T25, E1, P6, P13, D16, D18
    @Test
    void t20AndT25SignalRedInConfirmingReleasesToIdleWhenNoBoatWaits() {
        State confirmingNoBoat = new State(Mode.Confirming, false, false);
        Decision released = RiverController.onInput(
                confirmingNoBoat, RiverIn.SignalRed, Timing.SPEC);
        assertEquals(new State(Mode.Idle, false, true), released.next());
        assertEquals(List.of(new RiverOut.Release()), released.outputs());
    }

    // Verifies: T20, T25, T35, P13, D18
    @Test
    void t35FollowedByT20ReleasesSpanAfterLateSignalRed() {
        State passingUnconfirmed = new State(Mode.Passing, false, false);
        Decision confirming = RiverController.onInput(
                passingUnconfirmed, RiverIn.ChannelClear, Timing.SPEC);
        assertEquals(new State(Mode.Confirming, false, false), confirming.next());
        assertTrue(confirming.outputs().isEmpty());

        Decision released = RiverController.onInput(
                confirming.next(), RiverIn.SignalRed, Timing.SPEC);
        assertEquals(new State(Mode.Idle, false, true), released.next());
        assertEquals(List.of(new RiverOut.Release()), released.outputs());
    }
}
