package liftbridge;

import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Barriers;
import liftbridge.Messages.Light;
import liftbridge.Messages.RoadHardwareIn;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.RoadReply;

/**
 * Fake road hardware active object (SPEC.md, C2, D4, AS1, AS3, AS10, section 3.4).
 *
 * <p>Tracks the road light ({@link Light#Green} at rest), span car count ({@code 0}),
 * and barrier movement as a nanosecond due time while continuing to process incoming
 * car and controller messages. {@code Alarm} is warning-only and does not cancel an
 * in-flight barrier movement.
 *
 * <p>Implements: C2, D4, AS1, AS3, AS10
 */
public final class RoadHardware {
    /** Default barrier travel time in bridge milliseconds (TEST.md, section 3.4). */
    public static final long BARRIER_TRAVEL = 4_000L;

    /** Fake road hardware settings: travel duration and optional stuck movement index (0 = none). */
    public record Config(long barrierTravelMs, int stuckMovement) {
        public static final Config DEFAULT = new Config(BARRIER_TRAVEL, 0);

        public Config {
            if (barrierTravelMs < 0L) {
                throw new IllegalArgumentException("barrierTravelMs must be non-negative: " + barrierTravelMs);
            }
            if (stuckMovement < 0) {
                throw new IllegalArgumentException("stuckMovement must be non-negative: " + stuckMovement);
            }
        }
    }

    private RoadHardware() {}

    /** Runs the fake road hardware loop on its dedicated OS thread until {@code context.stopped()}. */
    public static void run(
            Config config,
            BlockingQueue<RoadHardwareIn> inbox,
            BlockingQueue<RoadIn> toRoad,
            BlockingQueue<RoadReply> toCars,
            RunContext context) {
        Objects.requireNonNull(config, "config");
        Objects.requireNonNull(inbox, "inbox");
        Objects.requireNonNull(toRoad, "toRoad");
        Objects.requireNonNull(toCars, "toCars");
        Objects.requireNonNull(context, "context");

        Light roadLight = Light.Green;
        int movementCount = 0;
        int spanCars = 0;
        Barriers movingTo = null;
        long moveDueNanos = 0L;

        while (!context.stopped()) {
            if (movingTo != null && RunContext.remainingNanos(moveDueNanos) <= 0L) {
                Barriers completed = movingTo;
                movingTo = null;
                RoadIn confirm = completed == Barriers.Down ? RoadIn.BarriersDown : RoadIn.BarriersUp;
                context.send(toRoad, confirm);
                continue;
            }

            Optional<RoadHardwareIn> next = movingTo != null
                    ? context.poll(inbox, RunContext.remainingNanos(moveDueNanos))
                    : context.poll(inbox);
            if (next.isEmpty()) {
                continue;
            }
            RoadHardwareIn msg = next.get();

            switch (msg) {
                case RoadHardwareIn.Light lightCmd -> {
                    roadLight = lightCmd.light();
                    RoadReply reply = roadLight == Light.Green ? RoadReply.Green : RoadReply.Red;
                    context.send(toCars, reply);
                }
                case RoadHardwareIn.Barriers barriersCmd -> {
                    movementCount++;
                    if (movementCount == config.stuckMovement()) {
                        movingTo = null;
                    } else {
                        movingTo = barriersCmd.barriers();
                        moveDueNanos = RunContext.deadlineInMs(config.barrierTravelMs());
                    }
                }
                case RoadHardwareIn.Enter enter -> {
                    if (roadLight == Light.Green) {
                        spanCars++;
                        if (spanCars == 1) {
                            context.send(toRoad, RoadIn.SpanOccupied);
                        }
                        context.send(toCars, RoadReply.Entered);
                    } else {
                        context.send(toCars, RoadReply.Stopped);
                    }
                }
                case RoadHardwareIn.Leave leave -> {
                    if (spanCars > 0) {
                        spanCars--;
                        if (spanCars == 0) {
                            context.send(toRoad, RoadIn.SpanClear);
                        }
                    }
                }
                case RoadHardwareIn.Alarm alarm -> {
                    // Warning-only; does not cancel an in-flight barrier movement (SPEC.md, X14).
                }
            }
        }
    }
}
