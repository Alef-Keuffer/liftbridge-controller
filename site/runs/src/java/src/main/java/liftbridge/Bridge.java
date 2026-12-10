package liftbridge;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.RiverHardwareIn;
import liftbridge.Messages.RiverIn;
import liftbridge.Messages.RiverReply;
import liftbridge.Messages.RoadHardwareIn;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.RoadReply;
import liftbridge.Messages.SpanHardwareIn;
import liftbridge.Messages.SpanIn;

/**
 * System wiring: creates the 8 bounded FIFO queues (6 inboxes + 2 reply queues),
 * starts all 6 dedicated OS threads, exposes environment endpoints, and stops all
 * threads cleanly (SPEC.md, C1, C2, D1, D4, section 3.4). Knows nothing of scenarios.
 *
 * <p>Implements: C1, C2, D1, D4
 */
public final class Bridge {
    /** Fault injection setting for fake hardware movements (TEST.md, section 3.1). */
    public sealed interface Stuck {
        record None() implements Stuck {}

        record Barriers(int movement) implements Stuck {
            public Barriers {
                if (movement < 1) {
                    throw new IllegalArgumentException("movement must be >= 1: " + movement);
                }
            }
        }

        record Span(int movement) implements Stuck {
            public Span {
                if (movement < 1) {
                    throw new IllegalArgumentException("movement must be >= 1: " + movement);
                }
            }
        }
    }

    /** Fake hardware travel durations and fault injection settings. */
    public record HardwareConfig(long barrierTravelMs, long spanTravelMs, Stuck stuck) {
        public static final HardwareConfig DEFAULT =
                new HardwareConfig(RoadHardware.BARRIER_TRAVEL, SpanHardware.SPAN_TRAVEL, new Stuck.None());

        public HardwareConfig {
            if (barrierTravelMs < 0L) {
                throw new IllegalArgumentException("barrierTravelMs must be non-negative: " + barrierTravelMs);
            }
            if (spanTravelMs < 0L) {
                throw new IllegalArgumentException("spanTravelMs must be non-negative: " + spanTravelMs);
            }
            Objects.requireNonNull(stuck, "stuck");
        }

        RoadHardware.Config roadConfig() {
            OptionalInt stuckMovement = stuck instanceof Stuck.Barriers b
                    ? OptionalInt.of(b.movement())
                    : OptionalInt.empty();
            return new RoadHardware.Config(barrierTravelMs, stuckMovement);
        }

        SpanHardware.Config spanConfig() {
            OptionalInt stuckMovement = stuck instanceof Stuck.Span s
                    ? OptionalInt.of(s.movement())
                    : OptionalInt.empty();
            return new SpanHardware.Config(spanTravelMs, stuckMovement);
        }
    }

    private final BlockingQueue<RoadHardwareIn> roadHardware;
    private final BlockingQueue<RiverHardwareIn> riverHardware;
    private final BlockingQueue<RoadReply> roadReplies;
    private final BlockingQueue<RiverReply> riverReplies;
    private final List<Thread> threads;
    private final RunContext context;

    private Bridge(
            BlockingQueue<RoadHardwareIn> roadHardware,
            BlockingQueue<RiverHardwareIn> riverHardware,
            BlockingQueue<RoadReply> roadReplies,
            BlockingQueue<RiverReply> riverReplies,
            List<Thread> threads,
            RunContext context) {
        this.roadHardware = roadHardware;
        this.riverHardware = riverHardware;
        this.roadReplies = roadReplies;
        this.riverReplies = riverReplies;
        this.threads = List.copyOf(threads);
        this.context = context;
    }

    /**
     * Creates the 8 bounded queues and starts all 6 dedicated OS threads
     * (3 controllers and 3 fake hardware devices).
     */
    public static Bridge start(Timing timing, HardwareConfig hardwareConfig, RunContext context) {
        Objects.requireNonNull(timing, "timing");
        Objects.requireNonNull(hardwareConfig, "hardwareConfig");
        Objects.requireNonNull(context, "context");

        BlockingQueue<RoadIn> roadInbox = RunContext.queue();
        BlockingQueue<RiverIn> riverInbox = RunContext.queue();
        BlockingQueue<SpanIn> spanInbox = RunContext.queue();
        BlockingQueue<RoadHardwareIn> roadHwInbox = RunContext.queue();
        BlockingQueue<RiverHardwareIn> riverHwInbox = RunContext.queue();
        BlockingQueue<SpanHardwareIn> spanHwInbox = RunContext.queue();
        BlockingQueue<RoadReply> roadReplies = RunContext.queue();
        BlockingQueue<RiverReply> riverReplies = RunContext.queue();

        RoadHardware.Config roadConfig = hardwareConfig.roadConfig();
        SpanHardware.Config spanConfig = hardwareConfig.spanConfig();

        List<Thread> threads = List.of(
                RunContext.startThread(
                        "road-controller",
                        () -> RoadController.run(timing, roadInbox, spanInbox, roadHwInbox, context)),
                RunContext.startThread(
                        "river-controller",
                        () -> RiverController.run(timing, riverInbox, spanInbox, riverHwInbox, context)),
                RunContext.startThread(
                        "span-controller",
                        () -> SpanController.run(timing, spanInbox, roadInbox, riverInbox, spanHwInbox, context)),
                RunContext.startThread(
                        "road-hardware",
                        () -> RoadHardware.run(roadConfig, roadHwInbox, roadInbox, roadReplies, context)),
                RunContext.startThread(
                        "river-hardware",
                        () -> RiverHardware.run(riverHwInbox, riverInbox, riverReplies, context)),
                RunContext.startThread(
                        "span-hardware",
                        () -> SpanHardware.run(spanConfig, spanHwInbox, spanInbox, context)));

        return new Bridge(roadHwInbox, riverHwInbox, roadReplies, riverReplies, threads, context);
    }

    /** Non-blocking attempt to send {@code Enter} to the fake road hardware. */
    public boolean tryEnter() {
        return roadHardware.offer(new RoadHardwareIn.Enter());
    }

    /** Non-blocking attempt to send {@code Leave} to the fake road hardware. */
    public boolean tryLeaveRoad() {
        return roadHardware.offer(new RoadHardwareIn.Leave());
    }

    /** Non-blocking attempt to send {@code Arrive} to the fake river hardware. */
    public boolean tryArrive() {
        return riverHardware.offer(new RiverHardwareIn.Arrive());
    }

    /** Non-blocking attempt to send {@code Pass} to the fake river hardware. */
    public boolean tryPass() {
        return riverHardware.offer(new RiverHardwareIn.Pass());
    }

    /** Non-blocking attempt to send {@code TurnBack} to the fake river hardware. */
    public boolean tryTurnBack() {
        return riverHardware.offer(new RiverHardwareIn.TurnBack());
    }

    /** Non-blocking attempt to send {@code Leave} to the fake river hardware. */
    public boolean tryLeaveRiver() {
        return riverHardware.offer(new RiverHardwareIn.Leave());
    }

    /** Sends {@code Enter} to the fake road hardware, retrying until queued or stopped. */
    public boolean enter() {
        return context.send(roadHardware, new RoadHardwareIn.Enter());
    }

    /** Sends {@code Leave} to the fake road hardware, retrying until queued or stopped. */
    public boolean leaveRoad() {
        return context.send(roadHardware, new RoadHardwareIn.Leave());
    }

    /** Sends {@code Arrive} to the fake river hardware, retrying until queued or stopped. */
    public boolean arrive() {
        return context.send(riverHardware, new RiverHardwareIn.Arrive());
    }

    /** Sends {@code Pass} to the fake river hardware, retrying until queued or stopped. */
    public boolean pass() {
        return context.send(riverHardware, new RiverHardwareIn.Pass());
    }

    /** Sends {@code TurnBack} to the fake river hardware, retrying until queued or stopped. */
    public boolean turnBack() {
        return context.send(riverHardware, new RiverHardwareIn.TurnBack());
    }

    /** Sends {@code Leave} to the fake river hardware, retrying until queued or stopped. */
    public boolean leaveRiver() {
        return context.send(riverHardware, new RiverHardwareIn.Leave());
    }

    /** Non-blocking poll for the next reply from the fake road hardware. */
    public Optional<RoadReply> pollRoadReply() {
        return RunContext.pollNow(roadReplies);
    }

    /** Non-blocking poll for the next reply from the fake river hardware. */
    public Optional<RiverReply> pollRiverReply() {
        return RunContext.pollNow(riverReplies);
    }

    /** Signals all 6 threads to stop, waits until all terminate, and rethrows any worker failure. */
    public void stop() {
        context.stop();
        RunContext.joinAll(threads);
        context.throwIfFailed();
    }
}
