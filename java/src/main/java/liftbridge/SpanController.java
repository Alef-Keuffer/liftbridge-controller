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

    /**
     * Pure decision function for M3 (SPEC.md, Figure 6, D5).
     *
     * <p>Implements: J2, P1, P2, P3, P4, P5, P11, D3, D5, D14, D15, D18, D19,
     * T13, T14, T15, T16, T17
     */
    public static Decision onInput(State state, SpanIn input, Timing timing) {
        Objects.requireNonNull(state, "state");
        Objects.requireNonNull(input, "input");
        Objects.requireNonNull(timing, "timing");

        return switch (input) {
            case SpanIn.Request() -> switch (state.mode()) {
                // Implements: T13, J2, P4, D3
                case RoadHolds -> new Decision(
                        new State(Mode.Revoking, state.requested()),
                        List.of(new SpanOut.Revoke()));
                // Implements: D14
                case Revoking, Raising, RiverHolds, Lowering, Fault ->
                        new Decision(state, List.of());
            };
            case SpanIn.Release(Side side) -> switch (state.mode()) {
                // Implements: T14, J2, P1, P4, D3, D19
                case Revoking -> side == Side.Road
                        ? new Decision(
                                new State(Mode.Raising, state.requested()),
                                List.of(
                                        new SpanOut.Motor(Motion.Raise),
                                        new SpanOut.StartTimer(timing.spanTime())))
                        : new Decision(state, List.of());
                // Implements: T16, J2, P2, P5, D3, D19
                case RiverHolds -> side == Side.River
                        ? new Decision(
                                new State(Mode.Lowering, state.requested()),
                                List.of(
                                        new SpanOut.Motor(Motion.Lower),
                                        new SpanOut.StartTimer(timing.spanTime())))
                        : new Decision(state, List.of());
                // Implements: D14
                case RoadHolds, Raising, Lowering, Fault -> new Decision(state, List.of());
            };
            case SpanIn.Raised() -> switch (state.mode()) {
                // Implements: T15, J2, P2, P4, D3, D19
                case Raising -> new Decision(
                        new State(Mode.RiverHolds, state.requested()),
                        List.of(
                                new SpanOut.StopTimer(),
                                new SpanOut.Granted(Side.River)));
                // Implements: D14
                case RoadHolds, Revoking, RiverHolds, Lowering, Fault ->
                        new Decision(state, List.of());
            };
            case SpanIn.Down() -> switch (state.mode()) {
                // Implements: T17, J2, P3, P5, D3, D18, D19
                case Lowering -> !state.requested()
                        ? new Decision(
                                new State(Mode.RoadHolds, false),
                                List.of(
                                        new SpanOut.StopTimer(),
                                        new SpanOut.Granted(Side.Road)))
                        : new Decision(state, List.of());
                // Implements: D14
                case RoadHolds, Revoking, Raising, RiverHolds, Fault ->
                        new Decision(state, List.of());
            };
            // Implements: D14
            case SpanIn.Timeout() -> new Decision(state, List.of());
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
