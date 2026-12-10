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

        public State withMode(Mode nextMode) {
            return new State(nextMode, clear, revoked);
        }

        public State withClear(boolean nextClear) {
            return new State(mode, nextClear, revoked);
        }

        public State withRevoked(boolean nextRevoked) {
            return new State(mode, clear, nextRevoked);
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

    // Implements: D14
    private static Decision ignore(State state) {
        return new Decision(state, List.of());
    }

    /**
     * Pure decision function for M1 (SPEC.md, Figure 4, D5).
     *
     * <p>Implements: J1, J2, A1, A2, E2, P1, P4, P5, P8, P9, P11, P12, P14, X9,
     * D5, D6, D11, D13, D14, D15, D18, D19, T1, T2, T3, T4, T5, T6, T7, T8, T26, T27,
     * T31, T32, T33
     */
    public static Decision onInput(State state, RoadIn input, Timing timing) {
        Objects.requireNonNull(state, "state");
        Objects.requireNonNull(input, "input");
        Objects.requireNonNull(timing, "timing");

        return switch (input) {
            case SpanOccupied -> switch (state.mode()) {
                // Implements: T1, J1
                case Open, Closing, Closed, Reopening, MinOpen ->
                        new Decision(state.withClear(false), List.of());
                // Implements: D14
                case WaitingClear, Fault -> ignore(state);
            };
            case SpanClear -> switch (state.mode()) {
                // Implements: T2, J1
                case Open, Closing, Closed, Reopening, MinOpen ->
                        new Decision(state.withClear(true), List.of());
                // Implements: T6, A1, P1, D11
                case WaitingClear -> new Decision(
                        state.withMode(Mode.Closed).withClear(true),
                        List.of(new RoadOut.Release()));
                // Implements: D14
                case Fault -> ignore(state);
            };
            case Revoke -> switch (state.mode()) {
                // Implements: T3, J2, P1, P4, D11, D19
                case Open -> new Decision(
                        state.withMode(Mode.Closing),
                        List.of(
                                new RoadOut.Light(Light.Red),
                                new RoadOut.Barriers(Barriers.Down),
                                new RoadOut.StartTimer(timing.barrierTime())));
                // Implements: T31, A2, P8, P9, D18
                case Closed, Reopening, MinOpen ->
                        new Decision(state.withRevoked(true), List.of());
                // Implements: D14
                case Closing, WaitingClear, Fault -> ignore(state);
            };
            case BarriersDown -> switch (state.mode()) {
                case Closing -> state.clear()
                        // Implements: T4, J2, P1, D11, D15, D19
                        ? new Decision(
                                state.withMode(Mode.Closed),
                                List.of(new RoadOut.StopTimer(), new RoadOut.Release()))
                        // Implements: T5, A1, P1, D11, D15, D19
                        : new Decision(
                                state.withMode(Mode.WaitingClear),
                                List.of(new RoadOut.StopTimer()));
                // Implements: D14
                case Open, WaitingClear, Closed, Reopening, MinOpen, Fault -> ignore(state);
            };
            case Granted -> switch (state.mode()) {
                // Implements: T7, J2, P5, D13, D19
                case Closed -> new Decision(
                        state.withMode(Mode.Reopening),
                        List.of(
                                new RoadOut.Barriers(Barriers.Up),
                                new RoadOut.StartTimer(timing.barrierTime())));
                // Implements: D14
                case Open, Closing, WaitingClear, Reopening, MinOpen, Fault -> ignore(state);
            };
            case BarriersUp -> switch (state.mode()) {
                // Implements: T8, J2, P5, P9, P14, D13, D15, D18, D19
                case Reopening -> new Decision(
                        state.withMode(Mode.MinOpen),
                        List.of(
                                new RoadOut.StopTimer(),
                                new RoadOut.Light(Light.Green),
                                new RoadOut.StartTimer(timing.roadMinOpen())));
                // Implements: D14
                case Open, Closing, WaitingClear, Closed, MinOpen, Fault -> ignore(state);
            };
            case Timeout -> switch (state.mode()) {
                // Implements: T26, T27, E2, P4, P5, P8, P11, P12, D6, D19
                case Closing, Reopening -> new Decision(
                        state.withMode(Mode.Fault),
                        List.of(new RoadOut.Alarm()));
                case MinOpen -> state.revoked()
                        // Implements: T32, A2, P8, P9, P14, D11, D18, D19
                        ? new Decision(
                                state.withMode(Mode.Closing).withRevoked(false),
                                List.of(
                                        new RoadOut.Light(Light.Red),
                                        new RoadOut.Barriers(Barriers.Down),
                                        new RoadOut.StartTimer(timing.barrierTime())))
                        // Implements: T33, J2, P9, D18
                        : new Decision(state.withMode(Mode.Open), List.of());
                // Implements: D6, D14, P12, X9
                case Open, WaitingClear, Closed, Fault -> ignore(state);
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
