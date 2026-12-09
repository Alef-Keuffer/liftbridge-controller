package liftbridge;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Entry;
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
     * Pure decision function for M1 (SPEC.md, D5).
     *
     * <p>Skeleton stub: transitions are implemented in controller tickets (J-4 through J-8).
     */
    public static Decision onInput(State state, RoadIn input, Timing timing) {
        Objects.requireNonNull(state, "state");
        Objects.requireNonNull(input, "input");
        Objects.requireNonNull(timing, "timing");
        return new Decision(state, List.of());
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
        boolean timerActive = false;
        long timerDeadlineNanos = 0L;

        while (!context.stopped()) {
            RoadIn input;
            if (timerActive && RunContext.remainingNanos(timerDeadlineNanos) <= 0L) {
                timerActive = false;
                input = RoadIn.Timeout;
            } else {
                Optional<RoadIn> next = timerActive
                        ? context.poll(inbox, RunContext.remainingNanos(timerDeadlineNanos))
                        : context.poll(inbox);
                if (next.isEmpty()) {
                    continue;
                }
                input = next.get();
            }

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
                    case RoadOut.StartTimer startTimer -> {
                        timerDeadlineNanos = RunContext.deadlineInMs(startTimer.ms());
                        timerActive = true;
                    }
                    case RoadOut.StopTimer stopTimer -> timerActive = false;
                }
            }
        }
    }
}
