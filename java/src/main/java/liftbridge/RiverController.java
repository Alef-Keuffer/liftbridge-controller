package liftbridge;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Entry;
import liftbridge.Messages.Light;
import liftbridge.Messages.RiverHardwareIn;
import liftbridge.Messages.RiverIn;
import liftbridge.Messages.RiverOut;
import liftbridge.Messages.Side;
import liftbridge.Messages.SpanIn;

/**
 * River controller active object (M2; SPEC.md, C1, D1, D5, D15, AS3, section 3.4).
 *
 * <p>Implements: C1, D1, D5, D15, AS3
 */
public final class RiverController {
    /** States of state machine M2 (SPEC.md, Figure 5). */
    public enum Mode {
        Idle,
        Waiting,
        Entering,
        Passing,
        Confirming
    }

    /** Immutable state of the river controller (SPEC.md, section 3.3). */
    public record State(Mode mode, boolean waiting, boolean confirmed) {
        /** Rest state (SPEC.md, AS3). */
        public static final State INITIAL = new State(Mode.Idle, false, true);

        public State {
            Objects.requireNonNull(mode, "mode");
        }

        public State withMode(Mode nextMode) {
            return new State(nextMode, waiting, confirmed);
        }

        public State withWaiting(boolean nextWaiting) {
            return new State(mode, nextWaiting, confirmed);
        }

        public State withConfirmed(boolean nextConfirmed) {
            return new State(mode, waiting, nextConfirmed);
        }
    }

    /** Result of one pure decision step: next state and ordered outputs. */
    public record Decision(State next, List<RiverOut> outputs) {
        public Decision {
            Objects.requireNonNull(next, "next");
            outputs = List.copyOf(outputs);
        }
    }

    private RiverController() {}

    // Implements: D14
    private static Decision ignore(State state) {
        return new Decision(state, List.of());
    }

    // Implements: T24, T25, A2, P8, P13, D3, D18, D20 (boatWaits choice in SPEC.md, Figure 5)
    private static Decision boatWaits(State state) {
        if (state.waiting()) {
            // Implements: T24, A2, P8, P13, D18, D20
            return new Decision(
                    state.withMode(Mode.Waiting),
                    List.of(new RiverOut.Request(), new RiverOut.Release()));
        }
        // Implements: T25, P13, D3
        return new Decision(state.withMode(Mode.Idle), List.of(new RiverOut.Release()));
    }

    /**
     * Pure decision function for M2 (SPEC.md, Figure 5, D5).
     *
     * <p>Implements: J2, A2, E1, P2, P4, P6, P8, P13, D3, D5, D7, D12, D14, D15, D16, D17, D18,
     * D20, T9, T10, T11, T12, T18, T19, T20, T22, T23, T24, T25, T35, T36
     */
    public static Decision onInput(State state, RiverIn input, Timing timing) {
        Objects.requireNonNull(state, "state");
        Objects.requireNonNull(input, "input");
        Objects.requireNonNull(timing, "timing");

        return switch (input) {
            case ApproachOccupied -> switch (state.mode()) {
                // Implements: T9, J2, P4, D3
                case Idle -> new Decision(
                        state.withMode(Mode.Waiting).withWaiting(true),
                        List.of(new RiverOut.Request()));
                // Implements: T22, A2, D17, D18
                case Waiting, Entering, Passing, Confirming ->
                        new Decision(state.withWaiting(true), List.of());
            };
            case ApproachClear -> switch (state.mode()) {
                // Implements: T23, D17
                case Idle, Waiting, Entering, Passing, Confirming ->
                        new Decision(state.withWaiting(false), List.of());
            };
            case Granted -> switch (state.mode()) {
                // Implements: T10, J2, P4, D3, D15
                case Waiting -> new Decision(
                        state.withMode(Mode.Entering),
                        List.of(
                                new RiverOut.Signal(Light.Green),
                                new RiverOut.StartTimer(timing.boatGiveUp())));
                // Implements: D14
                case Idle, Entering, Passing, Confirming -> ignore(state);
            };
            case ChannelOccupied -> switch (state.mode()) {
                // Implements: T11, J2, P2, P13, D12, D15
                case Entering -> new Decision(
                        state.withMode(Mode.Passing).withConfirmed(false),
                        List.of(
                                new RiverOut.Signal(Light.Red),
                                new RiverOut.StopTimer()));
                // Implements: T19, E1, P2, P13, D16
                case Confirming -> new Decision(state.withMode(Mode.Passing), List.of());
                // Implements: D14
                case Idle, Waiting, Passing -> ignore(state);
            };
            case SignalRed -> switch (state.mode()) {
                // Implements: T36, J2, P13
                case Passing -> new Decision(state.withConfirmed(true), List.of());
                // Implements: T20, E1, P6, P13, D16
                case Confirming -> boatWaits(state.withConfirmed(true));
                // Implements: D14
                case Idle, Waiting, Entering -> ignore(state);
            };
            case ChannelClear -> switch (state.mode()) {
                case Passing -> state.confirmed()
                        // Implements: T12, J2, P2, P13, D3
                        ? boatWaits(state)
                        // Implements: T35, P13
                        : new Decision(state.withMode(Mode.Confirming), List.of());
                // Implements: D14
                case Idle, Waiting, Entering, Confirming -> ignore(state);
            };
            case Timeout -> switch (state.mode()) {
                // Implements: T18, E1, P6, D16
                case Entering -> new Decision(
                        state.withMode(Mode.Confirming).withConfirmed(false),
                        List.of(new RiverOut.Signal(Light.Red)));
                // Implements: D14
                case Idle, Waiting, Passing, Confirming -> ignore(state);
            };
        };
    }

    /** Runs the river controller thread loop until {@code context.stopped()}. */
    public static void run(
            Timing timing,
            BlockingQueue<RiverIn> inbox,
            BlockingQueue<SpanIn> toSpan,
            BlockingQueue<RiverHardwareIn> toHardware,
            RunContext context) {
        Objects.requireNonNull(timing, "timing");
        Objects.requireNonNull(inbox, "inbox");
        Objects.requireNonNull(toSpan, "toSpan");
        Objects.requireNonNull(toHardware, "toHardware");
        Objects.requireNonNull(context, "context");

        State state = State.INITIAL;
        RunContext.ControllerTimer timer = new RunContext.ControllerTimer();

        while (!context.stopped()) {
            Optional<RiverIn> next = timer.nextInput(context, inbox, RiverIn.Timeout);
            if (next.isEmpty()) {
                continue;
            }
            RiverIn input = next.get();

            context.log(new Entry.RiverInput(input));
            Decision decision = onInput(state, input, timing);
            state = decision.next();

            for (RiverOut output : decision.outputs()) {
                context.log(new Entry.RiverOutput(output));
                switch (output) {
                    case RiverOut.Signal signal -> context.send(toHardware, new RiverHardwareIn.Signal(signal.light()));
                    case RiverOut.Request request -> context.send(toSpan, new SpanIn.Request());
                    case RiverOut.Release release -> context.send(toSpan, new SpanIn.Release(Side.River));
                    case RiverOut.StartTimer startTimer -> timer.startMs(startTimer.ms());
                    case RiverOut.StopTimer stopTimer -> timer.stop();
                }
            }
        }
    }
}
