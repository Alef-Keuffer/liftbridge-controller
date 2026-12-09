package liftbridge;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Entry;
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
     * Pure decision function for M2 (SPEC.md, D5).
     *
     * <p>Skeleton stub: transitions are implemented in controller tickets (J-4 through J-9).
     */
    public static Decision onInput(State state, RiverIn input, Timing timing) {
        Objects.requireNonNull(state, "state");
        Objects.requireNonNull(input, "input");
        Objects.requireNonNull(timing, "timing");
        return new Decision(state, List.of());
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
        boolean timerActive = false;
        long timerDeadlineNanos = 0L;

        while (!context.stopped()) {
            RiverIn input;
            if (timerActive && RunContext.remainingNanos(timerDeadlineNanos) <= 0L) {
                timerActive = false;
                input = RiverIn.Timeout;
            } else {
                Optional<RiverIn> next = timerActive
                        ? context.poll(inbox, RunContext.remainingNanos(timerDeadlineNanos))
                        : context.poll(inbox);
                if (next.isEmpty()) {
                    continue;
                }
                input = next.get();
            }

            context.log(new Entry.RiverInput(input));
            Decision decision = onInput(state, input, timing);
            state = decision.next();

            for (RiverOut output : decision.outputs()) {
                context.log(new Entry.RiverOutput(output));
                switch (output) {
                    case RiverOut.Signal signal -> context.send(toHardware, new RiverHardwareIn.Signal(signal.light()));
                    case RiverOut.Request request -> context.send(toSpan, new SpanIn.Request());
                    case RiverOut.Release release -> context.send(toSpan, new SpanIn.Release(Side.River));
                    case RiverOut.StartTimer startTimer -> {
                        timerDeadlineNanos = RunContext.deadlineInMs(startTimer.ms());
                        timerActive = true;
                    }
                    case RiverOut.StopTimer stopTimer -> timerActive = false;
                }
            }
        }
    }
}
