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
    }

    /** Result of one pure decision step: next state and ordered outputs. */
    public record Decision(State next, List<RiverOut> outputs) {
        public Decision {
            Objects.requireNonNull(next, "next");
            outputs = List.copyOf(outputs);
        }
    }

    private RiverController() {}

    /**
     * Pure decision function for M2 (SPEC.md, Figure 5, D5).
     *
     * <p>Implements: J2, P2, P4, P13, D3, D5, D12, D14, D15, D17, D18,
     * T9, T10, T11, T12, T23, T25, T35, T36
     */
    public static Decision onInput(State state, RiverIn input, Timing timing) {
        Objects.requireNonNull(state, "state");
        Objects.requireNonNull(input, "input");
        Objects.requireNonNull(timing, "timing");

        return switch (state.mode()) {
            case Idle -> switch (input) {
                // Implements: T9, J2, P4, D3
                case ApproachOccupied -> new Decision(
                        new State(Mode.Waiting, true, state.confirmed()),
                        List.of(new RiverOut.Request()));
                // Implements: T23, D17
                case ApproachClear -> new Decision(
                        new State(Mode.Idle, false, state.confirmed()), List.of());
                // Implements: D14
                case ChannelOccupied, ChannelClear, SignalRed, Granted, Timeout ->
                        new Decision(state, List.of());
            };
            case Waiting -> switch (input) {
                // Implements: T23, D17
                case ApproachClear -> new Decision(
                        new State(Mode.Waiting, false, state.confirmed()), List.of());
                // Implements: T10, J2, P4, D3, D15
                case Granted -> new Decision(
                        new State(Mode.Entering, state.waiting(), state.confirmed()),
                        List.of(
                                new RiverOut.Signal(Light.Green),
                                new RiverOut.StartTimer(timing.boatGiveUp())));
                // Implements: D14
                case ApproachOccupied, ChannelOccupied, ChannelClear, SignalRed, Timeout ->
                        new Decision(state, List.of());
            };
            case Entering -> switch (input) {
                // Implements: T23, D17
                case ApproachClear -> new Decision(
                        new State(Mode.Entering, false, state.confirmed()), List.of());
                // Implements: T11, J2, P2, P13, D12, D15
                case ChannelOccupied -> new Decision(
                        new State(Mode.Passing, state.waiting(), false),
                        List.of(
                                new RiverOut.Signal(Light.Red),
                                new RiverOut.StopTimer()));
                // Implements: D14
                case ApproachOccupied, ChannelClear, SignalRed, Granted, Timeout ->
                        new Decision(state, List.of());
            };
            case Passing -> switch (input) {
                // Implements: T23, D17
                case ApproachClear -> new Decision(
                        new State(Mode.Passing, false, state.confirmed()), List.of());
                // Implements: T36, J2, P13
                case SignalRed -> new Decision(
                        new State(Mode.Passing, state.waiting(), true), List.of());
                // Implements: T12, T25, T35, J2, P2, P13, D3, D18
                case ChannelClear -> {
                    if (!state.confirmed()) {
                        // Implements: T35, P13
                        yield new Decision(
                                new State(Mode.Confirming, state.waiting(), false), List.of());
                    }
                    if (!state.waiting()) {
                        // Implements: T12, T25, J2, P13, D18
                        yield new Decision(
                                new State(Mode.Idle, false, true),
                                List.of(new RiverOut.Release()));
                    }
                    yield new Decision(state, List.of());
                }
                // Implements: D14
                case ApproachOccupied, ChannelOccupied, Granted, Timeout ->
                        new Decision(state, List.of());
            };
            case Confirming -> switch (input) {
                // Implements: T23, D17
                case ApproachClear -> new Decision(
                        new State(Mode.Confirming, false, state.confirmed()), List.of());
                // Implements: D14
                case ApproachOccupied, ChannelOccupied, ChannelClear, SignalRed, Granted, Timeout ->
                        new Decision(state, List.of());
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
