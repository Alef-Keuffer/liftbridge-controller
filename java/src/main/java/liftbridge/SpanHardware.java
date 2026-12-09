package liftbridge;

import java.util.Objects;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Motion;
import liftbridge.Messages.SpanHardwareIn;
import liftbridge.Messages.SpanIn;

/**
 * Fake span hardware active object (SPEC.md, C2, D4, AS3, section 3.4).
 *
 * <p>Tracks {@code hwSpanPos} ({@link SpanPosition#Down} at rest) and models span
 * raising and lowering as nanosecond due times while continuing to poll its inbox.
 * {@code Alarm} is warning-only and does not cancel an in-flight span movement.
 *
 * <p>Implements: C2, D4, AS3
 */
public final class SpanHardware {
    /** Default span travel time in bridge milliseconds (TEST.md, section 3.4). */
    public static final long SPAN_TRAVEL = 15_000L;

    /** Physical span position tracked by the fake span hardware (SPEC.md, section 2.2, section 3.4). */
    public enum SpanPosition {
        Down,
        Rising,
        Raised,
        Lowering
    }

    /** Fake span hardware settings: travel duration and optional 1-based stuck movement index. */
    public record Config(long spanTravelMs, OptionalInt stuckMovement) {
        public static final Config DEFAULT = new Config(SPAN_TRAVEL, OptionalInt.empty());

        public Config {
            if (spanTravelMs < 0L) {
                throw new IllegalArgumentException("spanTravelMs must be non-negative: " + spanTravelMs);
            }
            Objects.requireNonNull(stuckMovement, "stuckMovement");
            if (stuckMovement.isPresent() && stuckMovement.getAsInt() < 1) {
                throw new IllegalArgumentException(
                        "stuckMovement must be >= 1 when present: " + stuckMovement.getAsInt());
            }
        }
    }

    /** Thread-confined span hardware position tracker (SPEC.md, AS3, section 3.4). */
    private static final class SpanDevice {
        private SpanPosition hwSpanPos = SpanPosition.Down;

        void startMotor(Motion motion) {
            hwSpanPos = motion == Motion.Raise ? SpanPosition.Rising : SpanPosition.Lowering;
        }

        SpanIn finishMotor(Motion motion) {
            hwSpanPos = motion == Motion.Raise ? SpanPosition.Raised : SpanPosition.Down;
            return switch (hwSpanPos) {
                case Raised -> new SpanIn.Raised();
                case Down -> new SpanIn.Down();
                case Rising, Lowering -> throw new IllegalStateException("Unexpected span position: " + hwSpanPos);
            };
        }
    }

    private SpanHardware() {}

    /** Runs the fake span hardware loop on its dedicated OS thread until {@code context.stopped()}. */
    public static void run(
            Config config,
            BlockingQueue<SpanHardwareIn> inbox,
            BlockingQueue<SpanIn> toSpan,
            RunContext context) {
        Objects.requireNonNull(config, "config");
        Objects.requireNonNull(inbox, "inbox");
        Objects.requireNonNull(toSpan, "toSpan");
        Objects.requireNonNull(context, "context");

        SpanDevice device = new SpanDevice();
        RunContext.PendingMovements<Motion> movements =
                new RunContext.PendingMovements<>(config.spanTravelMs(), config.stuckMovement());

        while (!context.stopped()) {
            Optional<RunContext.HardwareEvent<SpanHardwareIn, Motion>> next =
                    movements.nextEvent(context, inbox);
            if (next.isEmpty()) {
                continue;
            }
            switch (next.get()) {
                case RunContext.HardwareEvent.Completed<SpanHardwareIn, Motion> completed ->
                        context.send(toSpan, device.finishMotor(completed.target()));
                case RunContext.HardwareEvent.Message<SpanHardwareIn, Motion> msg -> {
                    switch (msg.message()) {
                        case SpanHardwareIn.Motor motorCmd -> {
                            device.startMotor(motorCmd.motion());
                            movements.start(motorCmd.motion());
                        }
                        case SpanHardwareIn.Alarm alarm -> {
                            // Warning-only; does not cancel an in-flight span movement (SPEC.md, X14).
                        }
                    }
                }
            }
        }
    }
}
