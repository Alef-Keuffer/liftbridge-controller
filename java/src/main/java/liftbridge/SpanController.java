package liftbridge;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Entry;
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

    private SpanController() {}

    /**
     * Pure decision function for M3 (SPEC.md, D5).
     *
     * <p>Skeleton stub: transitions are implemented in controller tickets (J-4 through J-8).
     */
    public static Decision onInput(State state, SpanIn input, Timing timing) {
        Objects.requireNonNull(state, "state");
        Objects.requireNonNull(input, "input");
        Objects.requireNonNull(timing, "timing");
        return new Decision(state, List.of());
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
        boolean timerActive = false;
        long timerDeadlineNanos = 0L;

        while (!context.stopped()) {
            SpanIn input;
            if (timerActive && RunContext.remainingNanos(timerDeadlineNanos) <= 0L) {
                timerActive = false;
                input = new SpanIn.Timeout();
            } else {
                Optional<SpanIn> next = timerActive
                        ? context.poll(inbox, RunContext.remainingNanos(timerDeadlineNanos))
                        : context.poll(inbox);
                if (next.isEmpty()) {
                    continue;
                }
                input = next.get();
            }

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
                    case SpanOut.StartTimer startTimer -> {
                        timerDeadlineNanos = RunContext.deadlineInMs(startTimer.ms());
                        timerActive = true;
                    }
                    case SpanOut.StopTimer stopTimer -> timerActive = false;
                }
            }
        }
    }
}
