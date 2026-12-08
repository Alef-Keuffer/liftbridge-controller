package liftbridge;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Barriers;
import liftbridge.Messages.Entry;
import liftbridge.Messages.Light;
import liftbridge.Messages.RoadHardwareIn;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.RoadOut;
import liftbridge.Messages.Side;
import liftbridge.Messages.SpanIn;

/**
 * Road controller active object (M1; SPEC.md, C1, D1, D5, D6, D15, D19, AS3, section 3.4).
 *
 * <p>Implements: C1, D1, D5, D15, AS3
 */
public final class RoadController {
    /** States of state machine M1 (SPEC.md, Figure 4). */
    public enum Mode {
        Open,
        Closing,
        WaitingClear,
        Closed,
        Reopening,
        MinOpen,
        Fault
    }

    /** Immutable state of the road controller (SPEC.md, section 3.3). */
    public record State(Mode mode, boolean clear, boolean revoked) {
        /** Rest state (SPEC.md, AS3). */
        public static final State INITIAL = new State(Mode.Open, true, false);

        public State {
            Objects.requireNonNull(mode, "mode");
        }
    }

    /** Result of one pure decision step: next state and ordered outputs. */
    public record Decision(State next, List<RoadOut> outputs) {
        public Decision {
            Objects.requireNonNull(next, "next");
            outputs = List.copyOf(outputs);
        }
    }

    private RoadController() {}

    /**
     * Pure decision function for M1 (SPEC.md, Figure 4, D5).
     *
     * <p>Implements: J1, J2, P1, P3, P4, P5, P9, P11, P14, D3, D5, D11, D13, D14, D15, D18, D19,
     * T1, T2, T3, T4, T7, T8, T33
     */
    public static Decision onInput(State state, RoadIn input, Timing timing) {
        Objects.requireNonNull(state, "state");
        Objects.requireNonNull(input, "input");
        Objects.requireNonNull(timing, "timing");

        return switch (state.mode()) {
            case Open -> switch (input) {
                // Implements: T1, J1
                case SpanOccupied -> new Decision(
                        new State(Mode.Open, false, state.revoked()), List.of());
                // Implements: T2, J1
                case SpanClear -> new Decision(
                        new State(Mode.Open, true, state.revoked()), List.of());
                // Implements: T3, J2, P1, P4, D11, D19
                case Revoke -> new Decision(
                        new State(Mode.Closing, state.clear(), state.revoked()),
                        List.of(
                                new RoadOut.Light(Light.Red),
                                new RoadOut.Barriers(Barriers.Down),
                                new RoadOut.StartTimer(timing.barrierTime())));
                // Implements: D14
                case BarriersDown, BarriersUp, Granted, Timeout -> new Decision(state, List.of());
            };
            case Closing -> switch (input) {
                // Implements: T1
                case SpanOccupied -> new Decision(
                        new State(Mode.Closing, false, state.revoked()), List.of());
                // Implements: T2
                case SpanClear -> new Decision(
                        new State(Mode.Closing, true, state.revoked()), List.of());
                // Implements: T4, J2, P1, P4, D3, D11, D19
                case BarriersDown -> {
                    if (state.clear()) {
                        yield new Decision(
                                new State(Mode.Closed, true, state.revoked()),
                                List.of(new RoadOut.StopTimer(), new RoadOut.Release()));
                    }
                    yield new Decision(state, List.of());
                }
                // Implements: D14
                case BarriersUp, Revoke, Granted, Timeout -> new Decision(state, List.of());
            };
            case WaitingClear, Fault -> new Decision(state, List.of());
            case Closed -> switch (input) {
                // Implements: T1
                case SpanOccupied -> new Decision(
                        new State(Mode.Closed, false, state.revoked()), List.of());
                // Implements: T2
                case SpanClear -> new Decision(
                        new State(Mode.Closed, true, state.revoked()), List.of());
                // Implements: T7, J2, P3, P5, D3, D13, D19
                case Granted -> new Decision(
                        new State(Mode.Reopening, state.clear(), state.revoked()),
                        List.of(
                                new RoadOut.Barriers(Barriers.Up),
                                new RoadOut.StartTimer(timing.barrierTime())));
                // Implements: D14
                case BarriersDown, BarriersUp, Revoke, Timeout -> new Decision(state, List.of());
            };
            case Reopening -> switch (input) {
                // Implements: T1
                case SpanOccupied -> new Decision(
                        new State(Mode.Reopening, false, state.revoked()), List.of());
                // Implements: T2
                case SpanClear -> new Decision(
                        new State(Mode.Reopening, true, state.revoked()), List.of());
                // Implements: T8, J2, P5, P9, P14, D13, D15, D18, D19
                case BarriersUp -> new Decision(
                        new State(Mode.MinOpen, state.clear(), state.revoked()),
                        List.of(
                                new RoadOut.StopTimer(),
                                new RoadOut.Light(Light.Green),
                                new RoadOut.StartTimer(timing.roadMinOpen())));
                // Implements: D14
                case BarriersDown, Revoke, Granted, Timeout -> new Decision(state, List.of());
            };
            case MinOpen -> switch (input) {
                // Implements: T1
                case SpanOccupied -> new Decision(
                        new State(Mode.MinOpen, false, state.revoked()), List.of());
                // Implements: T2
                case SpanClear -> new Decision(
                        new State(Mode.MinOpen, true, state.revoked()), List.of());
                // Implements: T33, J2, P9, D18
                case Timeout -> {
                    if (!state.revoked()) {
                        yield new Decision(new State(Mode.Open, state.clear(), false), List.of());
                    }
                    yield new Decision(state, List.of());
                }
                // Implements: D14
                case BarriersDown, BarriersUp, Revoke, Granted -> new Decision(state, List.of());
            };
        };
    }

    /** Runs the road controller thread loop until {@code context.stopped()}. */
    public static void run(
            Timing timing,
            BlockingQueue<RoadIn> inbox,
            BlockingQueue<SpanIn> toSpan,
            BlockingQueue<RoadHardwareIn> toHardware,
            RunContext context) {
        Objects.requireNonNull(timing, "timing");
        Objects.requireNonNull(inbox, "inbox");
        Objects.requireNonNull(toSpan, "toSpan");
        Objects.requireNonNull(toHardware, "toHardware");
        Objects.requireNonNull(context, "context");

        State state = State.INITIAL;
        RunContext.ControllerTimer timer = new RunContext.ControllerTimer();

        while (!context.stopped()) {
            Optional<RoadIn> next = timer.nextInput(context, inbox, RoadIn.Timeout);
            if (next.isEmpty()) {
                continue;
            }
            RoadIn input = next.get();

            context.log(new Entry.RoadInput(input));
            Decision decision = onInput(state, input, timing);
            state = decision.next();

            for (RoadOut output : decision.outputs()) {
                context.log(new Entry.RoadOutput(output));
                switch (output) {
                    case RoadOut.Light light -> context.send(toHardware, new RoadHardwareIn.Light(light.light()));
                    case RoadOut.Barriers barriers ->
                            context.send(toHardware, new RoadHardwareIn.Barriers(barriers.barriers()));
                    case RoadOut.Alarm alarm -> context.send(toHardware, new RoadHardwareIn.Alarm());
                    case RoadOut.Release release -> context.send(toSpan, new SpanIn.Release(Side.Road));
                    case RoadOut.StartTimer startTimer -> timer.startMs(startTimer.ms());
                    case RoadOut.StopTimer stopTimer -> timer.stop();
                }
            }
        }
    }
}
