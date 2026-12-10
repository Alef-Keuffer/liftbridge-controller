package liftbridge;

import java.util.Objects;

/**
 * Every message between the active objects of SPEC.md, section 3.1, and every
 * entry of the event log. Depends on no other module (SPEC.md, Figure 7).
 *
 * <p>Implements: D8
 */
public final class Messages {
    private Messages() {}

    /** Side that can hold the span (SPEC.md, section 3.1). */
    public enum Side { Road, River }

    /** Aspect of the road light or the boat signal (SPEC.md, C5). */
    public enum Light { Red, Green }

    /** Target position of the barriers (SPEC.md, C4). */
    public enum Barriers { Up, Down }

    /** Direction of the span motor (SPEC.md, section 3.1). */
    public enum Motion { Raise, Lower }

    /** Messages received by the road controller (SPEC.md, section 3.1). */
    public enum RoadIn {
        SpanOccupied,
        SpanClear,
        BarriersDown,
        BarriersUp,
        Revoke,
        Granted,
        Timeout
    }

    /** Commands and self-messages emitted by the road controller (SPEC.md, section 3.1). */
    public sealed interface RoadOut {
        record Light(Messages.Light light) implements RoadOut {
            public Light {
                Objects.requireNonNull(light, "light");
            }

            @Override
            public String toString() {
                return "Light(" + light + ")";
            }
        }

        record Barriers(Messages.Barriers barriers) implements RoadOut {
            public Barriers {
                Objects.requireNonNull(barriers, "barriers");
            }

            @Override
            public String toString() {
                return "Barriers(" + barriers + ")";
            }
        }

        record Alarm() implements RoadOut {
            @Override
            public String toString() {
                return "Alarm";
            }
        }

        record Release() implements RoadOut {
            @Override
            public String toString() {
                return "Release";
            }
        }

        record StartTimer(long ms) implements RoadOut {
            @Override
            public String toString() {
                return "StartTimer(" + ms + ")";
            }
        }

        record StopTimer() implements RoadOut {
            @Override
            public String toString() {
                return "StopTimer";
            }
        }
    }

    /** Messages received by the river controller (SPEC.md, section 3.1). */
    public enum RiverIn {
        ApproachOccupied,
        ApproachClear,
        ChannelOccupied,
        ChannelClear,
        SignalRed,
        Granted,
        Timeout
    }

    /** Commands and self-messages emitted by the river controller (SPEC.md, section 3.1). */
    public sealed interface RiverOut {
        record Signal(Messages.Light light) implements RiverOut {
            public Signal {
                Objects.requireNonNull(light, "light");
            }

            @Override
            public String toString() {
                return "Signal(" + light + ")";
            }
        }

        record Request() implements RiverOut {
            @Override
            public String toString() {
                return "Request";
            }
        }

        record Release() implements RiverOut {
            @Override
            public String toString() {
                return "Release";
            }
        }

        record StartTimer(long ms) implements RiverOut {
            @Override
            public String toString() {
                return "StartTimer(" + ms + ")";
            }
        }

        record StopTimer() implements RiverOut {
            @Override
            public String toString() {
                return "StopTimer";
            }
        }
    }

    /** Messages received by the span controller (SPEC.md, section 3.1). */
    public sealed interface SpanIn {
        record Request() implements SpanIn {
            @Override
            public String toString() {
                return "Request";
            }
        }

        record Release(Side side) implements SpanIn {
            public Release {
                Objects.requireNonNull(side, "side");
            }

            @Override
            public String toString() {
                return "Release(" + side + ")";
            }
        }

        record Raised() implements SpanIn {
            @Override
            public String toString() {
                return "Raised";
            }
        }

        record Down() implements SpanIn {
            @Override
            public String toString() {
                return "Down";
            }
        }

        record Timeout() implements SpanIn {
            @Override
            public String toString() {
                return "Timeout";
            }
        }
    }

    /** Commands and self-messages emitted by the span controller (SPEC.md, section 3.1). */
    public sealed interface SpanOut {
        record Motor(Motion motion) implements SpanOut {
            public Motor {
                Objects.requireNonNull(motion, "motion");
            }

            @Override
            public String toString() {
                return "Motor(" + motion + ")";
            }
        }

        record Alarm() implements SpanOut {
            @Override
            public String toString() {
                return "Alarm";
            }
        }

        record Revoke() implements SpanOut {
            @Override
            public String toString() {
                return "Revoke";
            }
        }

        record Granted(Side side) implements SpanOut {
            public Granted {
                Objects.requireNonNull(side, "side");
            }

            @Override
            public String toString() {
                return "Granted(" + side + ")";
            }
        }

        record StartTimer(long ms) implements SpanOut {
            @Override
            public String toString() {
                return "StartTimer(" + ms + ")";
            }
        }

        record StopTimer() implements SpanOut {
            @Override
            public String toString() {
                return "StopTimer";
            }
        }
    }

    /** Messages received by the fake road hardware (SPEC.md, section 3.1). */
    public sealed interface RoadHardwareIn {
        record Enter() implements RoadHardwareIn {}

        record Leave() implements RoadHardwareIn {}

        record Light(Messages.Light light) implements RoadHardwareIn {
            public Light {
                Objects.requireNonNull(light, "light");
            }
        }

        record Barriers(Messages.Barriers barriers) implements RoadHardwareIn {
            public Barriers {
                Objects.requireNonNull(barriers, "barriers");
            }
        }

        record Alarm() implements RoadHardwareIn {}
    }

    /** Messages received by the fake river hardware (SPEC.md, section 3.1). */
    public sealed interface RiverHardwareIn {
        record Arrive() implements RiverHardwareIn {}

        record TurnBack() implements RiverHardwareIn {}

        record Pass() implements RiverHardwareIn {}

        record Leave() implements RiverHardwareIn {}

        record Signal(Messages.Light light) implements RiverHardwareIn {
            public Signal {
                Objects.requireNonNull(light, "light");
            }
        }
    }

    /** Messages received by the fake span hardware (SPEC.md, section 3.1). */
    public sealed interface SpanHardwareIn {
        record Motor(Motion motion) implements SpanHardwareIn {
            public Motor {
                Objects.requireNonNull(motion, "motion");
            }
        }

        record Alarm() implements SpanHardwareIn {}
    }

    /** Replies from the fake road hardware to the car environment (SPEC.md, section 3.1). */
    public enum RoadReply { Green, Red, Entered, Stopped }

    /** Replies from the fake river hardware to the boat environment (SPEC.md, section 3.1). */
    public enum RiverReply { Green, Red, Passed, Stopped }

    /**
     * One logged controller event (SPEC.md, section 3.1).
     *
     * <p>Implements: D8
     */
    public sealed interface Entry {
        /** Formats this entry in the exact text of SPEC.md, section 3.1. */
        String format();

        /**
         * Returns {@code true} if this entry is the received copy of an
         * inter-controller message, omitted from actual logs for tracecheck
         * (SPEC.md, section 3.1).
         */
        boolean isReceivedCopy();

        record RoadInput(RoadIn input) implements Entry {
            public RoadInput {
                Objects.requireNonNull(input, "input");
            }

            @Override
            public String format() {
                return "In(Road, " + input + ")";
            }

            @Override
            public boolean isReceivedCopy() {
                return input == RoadIn.Revoke || input == RoadIn.Granted;
            }

            @Override
            public String toString() {
                return format();
            }
        }

        record RoadOutput(RoadOut output) implements Entry {
            public RoadOutput {
                Objects.requireNonNull(output, "output");
            }

            @Override
            public String format() {
                return "Out(Road, " + output + ")";
            }

            @Override
            public boolean isReceivedCopy() {
                return false;
            }

            @Override
            public String toString() {
                return format();
            }
        }

        record RiverInput(RiverIn input) implements Entry {
            public RiverInput {
                Objects.requireNonNull(input, "input");
            }

            @Override
            public String format() {
                return "In(River, " + input + ")";
            }

            @Override
            public boolean isReceivedCopy() {
                return input == RiverIn.Granted;
            }

            @Override
            public String toString() {
                return format();
            }
        }

        record RiverOutput(RiverOut output) implements Entry {
            public RiverOutput {
                Objects.requireNonNull(output, "output");
            }

            @Override
            public String format() {
                return "Out(River, " + output + ")";
            }

            @Override
            public boolean isReceivedCopy() {
                return false;
            }

            @Override
            public String toString() {
                return format();
            }
        }

        record SpanInput(SpanIn input) implements Entry {
            public SpanInput {
                Objects.requireNonNull(input, "input");
            }

            @Override
            public String format() {
                return "In(Span, " + input + ")";
            }

            @Override
            public boolean isReceivedCopy() {
                return switch (input) {
                    case SpanIn.Request r -> true;
                    case SpanIn.Release r -> true;
                    case SpanIn.Raised r -> false;
                    case SpanIn.Down d -> false;
                    case SpanIn.Timeout t -> false;
                };
            }

            @Override
            public String toString() {
                return format();
            }
        }

        record SpanOutput(SpanOut output) implements Entry {
            public SpanOutput {
                Objects.requireNonNull(output, "output");
            }

            @Override
            public String format() {
                return "Out(Span, " + output + ")";
            }

            @Override
            public boolean isReceivedCopy() {
                return false;
            }

            @Override
            public String toString() {
                return format();
            }
        }
    }
}
