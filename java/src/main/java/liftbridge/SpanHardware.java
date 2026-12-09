package liftbridge;

import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Motion;
import liftbridge.Messages.SpanHardwareIn;
import liftbridge.Messages.SpanIn;

/**
 * Fake span hardware active object (SPEC.md, C2, D4, AS3, section 3.4).
 *
 * <p>Models span raising and lowering as nanosecond due times while continuing
 * to poll its inbox. {@code Alarm} is warning-only and does not cancel an
 * in-flight span movement.
 *
 * <p>Implements: C2, D4, AS3
 */
public final class SpanHardware {
    /** Default span travel time in bridge milliseconds (TEST.md, section 3.4). */
    public static final long SPAN_TRAVEL = 15_000L;

    /** Fake span hardware settings: travel duration and optional stuck movement index (0 = none). */
    public record Config(long spanTravelMs, int stuckMovement) {
        public static final Config DEFAULT = new Config(SPAN_TRAVEL, 0);

        public Config {
            if (spanTravelMs < 0L) {
                throw new IllegalArgumentException("spanTravelMs must be non-negative: " + spanTravelMs);
            }
            if (stuckMovement < 0) {
                throw new IllegalArgumentException("stuckMovement must be non-negative: " + stuckMovement);
            }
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

        int movementCount = 0;
        Motion moving = null;
        long moveDueNanos = 0L;

        while (!context.stopped()) {
            if (moving != null && RunContext.remainingNanos(moveDueNanos) <= 0L) {
                Motion completed = moving;
                moving = null;
                SpanIn confirm = completed == Motion.Raise ? new SpanIn.Raised() : new SpanIn.Down();
                context.send(toSpan, confirm);
                continue;
            }

            Optional<SpanHardwareIn> next = moving != null
                    ? context.poll(inbox, RunContext.remainingNanos(moveDueNanos))
                    : context.poll(inbox);
            if (next.isEmpty()) {
                continue;
            }
            SpanHardwareIn msg = next.get();

            switch (msg) {
                case SpanHardwareIn.Motor motorCmd -> {
                    movementCount++;
                    if (movementCount == config.stuckMovement()) {
                        moving = null;
                    } else {
                        moving = motorCmd.motion();
                        moveDueNanos = RunContext.deadlineInMs(config.spanTravelMs());
                    }
                }
                case SpanHardwareIn.Alarm alarm -> {
                    // Warning-only; does not cancel an in-flight span movement (SPEC.md, X14).
                }
            }
        }
    }
}
