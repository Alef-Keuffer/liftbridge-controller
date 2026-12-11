package liftbridge;

import java.util.Objects;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Barriers;
import liftbridge.Messages.Light;
import liftbridge.Messages.RoadHardwareIn;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.RoadReply;

/**
 * Fake road hardware active object (SPEC.md, C2, D4, AS1, AS3, AS10, section 3.4).
 *
 * <p>Tracks {@code hwRoadLight} ({@link Light#Green} at rest), {@code hwBarriers}
 * ({@link Barriers#Up} at rest), span car count ({@code 0}), and barrier movement
 * as a nanosecond due time while continuing to process incoming car and controller
 * messages. {@code Alarm} is warning-only and does not cancel an in-flight barrier movement.
 *
 * <p>Implements: C2, D4, AS1, AS3, AS10
 */
public final class RoadHardware {
    /** Default barrier travel time in bridge milliseconds (TEST.md, section 3.4). */
    public static final long BARRIER_TRAVEL = 4_000L;

    /** Fake road hardware settings: travel duration and optional 1-based stuck movement index. */
    public record Config(long barrierTravelMs, OptionalInt stuckMovement) {
        public static final Config DEFAULT = new Config(BARRIER_TRAVEL, OptionalInt.empty());

        public Config {
            if (barrierTravelMs < 0L) {
                throw new IllegalArgumentException("barrierTravelMs must be non-negative: " + barrierTravelMs);
            }
            Objects.requireNonNull(stuckMovement, "stuckMovement");
            if (stuckMovement.isPresent() && stuckMovement.getAsInt() < 1) {
                throw new IllegalArgumentException(
                        "stuckMovement must be >= 1 when present: " + stuckMovement.getAsInt());
            }
        }
    }

    /** Thread-confined road hardware device state (SPEC.md, AS3, section 3.4). */
    private static final class RoadDevice {
        private Light hwRoadLight = Light.Green;
        private Barriers hwBarriers = Barriers.Up;
        private int spanCars;

        Light roadLight() {
            return hwRoadLight;
        }

        void setRoadLight(Light light) {
            hwRoadLight = light;
        }

        RoadIn finishBarriers(Barriers target) {
            hwBarriers = target;
            return hwBarriers == Barriers.Down ? RoadIn.BarriersDown : RoadIn.BarriersUp;
        }

        boolean carEntered() {
            spanCars++;
            return spanCars == 1;
        }

        boolean carLeft() {
            if (spanCars > 0) {
                spanCars--;
                return spanCars == 0;
            }
            return false;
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

        RoadDevice device = new RoadDevice();
        RunContext.PendingMovements<Barriers> movements =
                new RunContext.PendingMovements<>(config.barrierTravelMs(), config.stuckMovement());

        while (!context.stopped()) {
            Optional<RunContext.HardwareEvent<RoadHardwareIn, Barriers>> next =
                    movements.nextEvent(context, inbox);
            if (next.isEmpty()) {
                continue;
            }
            switch (next.get()) {
                case RunContext.HardwareEvent.Completed<RoadHardwareIn, Barriers> completed ->
                        context.send(toRoad, device.finishBarriers(completed.target()));
                case RunContext.HardwareEvent.Message<RoadHardwareIn, Barriers> msg ->
                        handleMessage(msg.message(), device, movements, toRoad, toCars, context);
            }
        }
    }

    private static void handleMessage(
            RoadHardwareIn msg,
            RoadDevice device,
            RunContext.PendingMovements<Barriers> movements,
            BlockingQueue<RoadIn> toRoad,
            BlockingQueue<RoadReply> toCars,
            RunContext context) {
        switch (msg) {
            case RoadHardwareIn.Light lightCmd -> {
                device.setRoadLight(lightCmd.light());
                RoadReply reply = device.roadLight() == Light.Green ? RoadReply.Green : RoadReply.Red;
                context.send(toCars, reply);
            }
            case RoadHardwareIn.Barriers barriersCmd -> movements.start(barriersCmd.barriers());
            case RoadHardwareIn.Enter enter -> {
                if (device.roadLight() == Light.Green) {
                    if (device.carEntered()) {
                        context.send(toRoad, RoadIn.SpanOccupied);
                    }
                    context.send(toCars, RoadReply.Entered);
                } else {
                    context.send(toCars, RoadReply.Stopped);
                }
            }
            case RoadHardwareIn.Leave leave -> {
                if (device.carLeft()) {
                    context.send(toRoad, RoadIn.SpanClear);
                }
            }
            case RoadHardwareIn.Alarm alarm -> {
                // Warning-only; does not cancel an in-flight barrier movement (SPEC.md, X14).
            }
        }
    }
}
