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
 * <p>Verifies: T12, T18, T19, T20, T22, T24, T25, T35, T36, A2, E1, P2, P8, P13, D5, D16,
 * D17, D18, D20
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

    // Verifies: T22, A2, D17, D18
    @Test
    void t22ApproachOccupiedSetsWaitingWithoutRequestInNonIdleStates() {
        List<Mode> nonIdleModes = List.of(Mode.Waiting, Mode.Entering, Mode.Passing, Mode.Confirming);
        for (Mode mode : nonIdleModes) {
            for (boolean confirmed : List.of(false, true)) {
                State before = State.INITIAL.withMode(mode).withWaiting(false).withConfirmed(confirmed);
                Decision decision = RiverController.onInput(
                        before, RiverIn.ApproachOccupied, Timing.SPEC);
                assertEquals(
                        before.withWaiting(true),
                        decision.next(),
                        "T22 should set waiting=true in " + mode);
                assertTrue(
                        decision.outputs().isEmpty(),
                        "T22 must send no Request in " + mode);
            }
        }
    }

    // Verifies: T12, T24, A2, P8, P13, D18, D20
    @Test
    void t12AndT24ChannelClearWhileWaitingEmitsRequestBeforeRelease() {
        State passingWaiting = State.INITIAL
                .withMode(Mode.Passing)
                .withWaiting(true)
                .withConfirmed(true);
        Decision decision = RiverController.onInput(
                passingWaiting, RiverIn.ChannelClear, Timing.SPEC);
        assertEquals(passingWaiting.withMode(Mode.Waiting), decision.next());
        assertEquals(
                List.of(new RiverOut.Request(), new RiverOut.Release()),
                decision.outputs());
    }

    // Verifies: T19, E1, P2, P13, D16
    @Test
    void t19ChannelOccupiedInConfirmingEntersPassingWithNoOutputs() {
        State confirmingNoBoat = new State(Mode.Confirming, false, false);
        Decision decisionNoBoat = RiverController.onInput(
                confirmingNoBoat, RiverIn.ChannelOccupied, Timing.SPEC);
        assertEquals(new State(Mode.Passing, false, false), decisionNoBoat.next());
        assertTrue(decisionNoBoat.outputs().isEmpty());

        State confirmingBoatWaiting = new State(Mode.Confirming, true, false);
        Decision decisionBoatWaiting = RiverController.onInput(
                confirmingBoatWaiting, RiverIn.ChannelOccupied, Timing.SPEC);
        assertEquals(new State(Mode.Passing, true, false), decisionBoatWaiting.next());
        assertTrue(decisionBoatWaiting.outputs().isEmpty());
    }

    // Verifies: T20, T24, A2, E1, P8, P13, D16, D18, D20
    @Test
    void t20AndT24SignalRedWhileWaitingEmitsRequestBeforeRelease() {
        State confirmingWaiting = State.INITIAL
                .withMode(Mode.Confirming)
                .withWaiting(true)
                .withConfirmed(false);
        Decision decision = RiverController.onInput(
                confirmingWaiting, RiverIn.SignalRed, Timing.SPEC);
        assertEquals(
                confirmingWaiting.withMode(Mode.Waiting).withConfirmed(true),
                decision.next());
        assertEquals(
                List.of(new RiverOut.Request(), new RiverOut.Release()),
                decision.outputs());
    }
}
