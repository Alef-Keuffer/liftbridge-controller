package liftbridge;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Entry;
import liftbridge.Messages.Motion;
import liftbridge.Messages.RiverIn;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.Side;
import liftbridge.Messages.SpanHardwareIn;
import liftbridge.Messages.SpanIn;
import liftbridge.Messages.SpanOut;

/**
 * Span controller active object (M3; SPEC.md, C1, D1, D3, D5, D6, D15, D19, AS3, section 3.4).
 *
 * <p>Implements: C1, D1, D3, D5, D15, AS3
 */
public final class SpanController {
    /** States of state machine M3 (SPEC.md, Figure 6). */
    public enum Mode {
        RoadHolds,
        Revoking,
        Raising,
        RiverHolds,
        Lowering,
        Fault
    }

    /** Immutable state of the span controller (SPEC.md, section 3.3). */
    public record State(Mode mode, boolean requested) {
        /** Rest state (SPEC.md, AS3). */
        public static final State INITIAL = new State(Mode.RoadHolds, false);

        public State {
            Objects.requireNonNull(mode, "mode");
        }

        public State withMode(Mode nextMode) {
            return new State(nextMode, requested);
        }

        public State withRequested(boolean nextRequested) {
            return new State(mode, nextRequested);
        }
    }

    /** Result of one pure decision step: next state and ordered outputs. */
    public record Decision(State next, List<SpanOut> outputs) {
        public Decision {
            Objects.requireNonNull(next, "next");
            outputs = List.copyOf(outputs);
        }
    }

    private static final SpanIn TIMEOUT = new SpanIn.Timeout();

    private SpanController() {}

    // Implements: D14
    private static Decision ignore(State state) {
        return new Decision(state, List.of());
    }

    /**
     * Pure decision function for M3 (SPEC.md, Figure 6, D5).
     *
     * <p>Implements: J2, A2, E3, P1, P2, P3, P4, P5, P8, P11, P12, X9, D3, D5, D6, D14, D15, D18,
     * D19, D20, T13, T14, T15, T16, T17, T28, T29, T30, T34
     */
    public static Decision onInput(State state, SpanIn input, Timing timing) {
        Objects.requireNonNull(state, "state");
        Objects.requireNonNull(input, "input");
        Objects.requireNonNull(timing, "timing");

        return switch (input) {
            case SpanIn.Request() -> switch (state.mode()) {
                // Implements: T13, J2, P4, D3
                case RoadHolds -> new Decision(
                        state.withMode(Mode.Revoking),
                        List.of(new SpanOut.Revoke()));
                // Implements: T30, A2, P8, D18
                case RiverHolds, Lowering ->
                        new Decision(state.withRequested(true), List.of());
                // Implements: D14
                case Revoking, Raising, Fault -> ignore(state);
            };
            case SpanIn.Release(Side side) -> switch (state.mode()) {
                // Implements: T14, J2, P1, P4, D3, D19
                case Revoking -> side == Side.Road
                        ? new Decision(
                                state.withMode(Mode.Raising),
                                List.of(
                                        new SpanOut.Motor(Motion.Raise),
                                        new SpanOut.StartTimer(timing.spanTime())))
                        : ignore(state);
                // Implements: T16, J2, P2, P5, D3, D19
                case RiverHolds -> side == Side.River
                        ? new Decision(
                                state.withMode(Mode.Lowering),
                                List.of(
                                        new SpanOut.Motor(Motion.Lower),
                                        new SpanOut.StartTimer(timing.spanTime())))
                        : ignore(state);
                // Implements: D14
                case RoadHolds, Raising, Lowering, Fault -> ignore(state);
            };
            case SpanIn.Raised() -> switch (state.mode()) {
                // Implements: T15, J2, P2, P4, D3, D19
                case Raising -> new Decision(
                        state.withMode(Mode.RiverHolds),
                        List.of(
                                new SpanOut.StopTimer(),
                                new SpanOut.Granted(Side.River)));
                // Implements: D14
                case RoadHolds, Revoking, RiverHolds, Lowering, Fault -> ignore(state);
            };
            case SpanIn.Down() -> switch (state.mode()) {
                case Lowering -> state.requested()
                        // Implements: T34, A2, P8, D3, D18, D19, D20
                        ? new Decision(
                                state.withMode(Mode.Revoking).withRequested(false),
                                List.of(
                                        new SpanOut.StopTimer(),
                                        new SpanOut.Revoke(),
                                        new SpanOut.Granted(Side.Road)))
                        // Implements: T17, J2, P3, P5, D3, D19
                        : new Decision(
                                state.withMode(Mode.RoadHolds),
                                List.of(
                                        new SpanOut.StopTimer(),
                                        new SpanOut.Granted(Side.Road)));
                // Implements: D14
                case RoadHolds, Revoking, Raising, RiverHolds, Fault -> ignore(state);
            };
            case SpanIn.Timeout() -> switch (state.mode()) {
                // Implements: T28, T29, E3, P4, P5, P8, P11, P12, D6, D19
                case Raising, Lowering -> new Decision(
                        state.withMode(Mode.Fault),
                        List.of(new SpanOut.Alarm()));
                // Implements: D6, D14, P12, X9
                case RoadHolds, Revoking, RiverHolds, Fault -> ignore(state);
            };
        };
    }

    /** Runs the span controller thread loop until {@code context.stopped()}. */
    public static void run(
            Timing timing,
            BlockingQueue<SpanIn> inbox,
            BlockingQueue<RoadIn> toRoad,
            BlockingQueue<RiverIn> toRiver,
            BlockingQueue<SpanHardwareIn> toHardware,
            RunContext context) {
        Objects.requireNonNull(timing, "timing");
        Objects.requireNonNull(inbox, "inbox");
        Objects.requireNonNull(toRoad, "toRoad");
        Objects.requireNonNull(toRiver, "toRiver");
        Objects.requireNonNull(toHardware, "toHardware");
        Objects.requireNonNull(context, "context");

        State state = State.INITIAL;
        RunContext.ControllerTimer timer = new RunContext.ControllerTimer();

        while (!context.stopped()) {
            Optional<SpanIn> next = timer.nextInput(context, inbox, TIMEOUT);
            if (next.isEmpty()) {
                continue;
            }
            SpanIn input = next.get();

            context.log(new Entry.SpanInput(input));
            Decision decision = onInput(state, input, timing);
            state = decision.next();

            for (SpanOut output : decision.outputs()) {
                context.log(new Entry.SpanOutput(output));
                switch (output) {
                    case SpanOut.Motor motor -> context.send(toHardware, new SpanHardwareIn.Motor(motor.motion()));
                    case SpanOut.Alarm alarm -> context.send(toHardware, new SpanHardwareIn.Alarm());
                    case SpanOut.Revoke revoke -> context.send(toRoad, RoadIn.Revoke);
                    case SpanOut.Granted granted -> {
                        if (granted.side() == Side.Road) {
                            context.send(toRoad, RoadIn.Granted);
                        } else {
                            context.send(toRiver, RiverIn.Granted);
                        }
                    }
                    case SpanOut.StartTimer startTimer -> timer.startMs(startTimer.ms());
                    case SpanOut.StopTimer stopTimer -> timer.stop();
                }
            }
        }
    }
}
