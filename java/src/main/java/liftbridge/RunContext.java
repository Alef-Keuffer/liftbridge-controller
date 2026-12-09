package liftbridge;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import liftbridge.Messages.Entry;

/**
 * Shared per-run context: monotonic clock, locked event log, stop flag, and
 * bounded queue/timer/thread helpers (SPEC.md, C1, D8, D9, section 3.4).
 *
 * <p>Implements: C1, D8, D9
 */
public final class RunContext {
    /** Bounded queue capacity for every inbox and reply queue (SPEC.md, C1). */
    public static final int QUEUE = 16;

    /** Maximum inbox poll interval in real milliseconds (TEST.md, section 3.4). */
    public static final long POLL_MS = 2L;

    /** Fine monotonic clock units per millisecond (nanoseconds from {@link System#nanoTime()}). */
    public static final long FINE_PER_MS = 1_000_000L;

    /** Maximum inbox poll interval in nanoseconds. */
    public static final long POLL_NANOS = POLL_MS * FINE_PER_MS;

    /** One logged event with its raw monotonic reading in nanoseconds since run start. */
    public record Logged(long elapsedNanos, Entry entry) {
        public Logged {
            Objects.requireNonNull(entry, "entry");
        }
    }

    private final long startNanos = System.nanoTime();
    private final List<Logged> trace = new ArrayList<>();
    private long lastLoggedNanos;
    private final AtomicBoolean stop = new AtomicBoolean(false);
    private final AtomicReference<Optional<Throwable>> failure = new AtomicReference<>(Optional.empty());

    /** Returns nanoseconds elapsed since this run started. */
    public long elapsedNanos() {
        return Math.max(0L, System.nanoTime() - startNanos);
    }

    /**
     * Appends an entry to the event log. Reads {@link System#nanoTime()} inside
     * the lock so timestamps are non-decreasing across threads (SPEC.md, section 3.4).
     */
    public void log(Entry entry) {
        Objects.requireNonNull(entry, "entry");
        synchronized (trace) {
            long elapsed = Math.max(0L, System.nanoTime() - startNanos);
            trace.add(new Logged(elapsed, entry));
            lastLoggedNanos = elapsed;
        }
    }

    /** Returns the elapsed nanoseconds of the last logged entry, or {@code 0} at run start. */
    public long lastLoggedNanos() {
        synchronized (trace) {
            return lastLoggedNanos;
        }
    }

    /** Signals all controller and fake hardware threads to stop. */
    public void stop() {
        stop.set(true);
    }

    /** Returns {@code true} once {@link #stop()} has been called. */
    public boolean stopped() {
        return stop.get();
    }

    /**
     * Records the first unexpected worker-thread exception (such as an interrupt
     * while the run is active) and stops the run so callers never drop messages
     * or spin silently.
     */
    public void fail(Throwable cause) {
        Objects.requireNonNull(cause, "cause");
        failure.updateAndGet(prev -> prev.isPresent() ? prev : Optional.of(cause));
        stop();
    }

    /**
     * Throws an {@link IllegalStateException} if any worker thread recorded an
     * unexpected exception via {@link #fail(Throwable)}.
     */
    public void throwIfFailed() {
        failure.get().ifPresent(cause -> {
            throw new IllegalStateException("Bridge worker thread failed unexpectedly", cause);
        });
    }

    /** Returns an immutable snapshot of the event log. */
    public List<Logged> trace() {
        synchronized (trace) {
            return List.copyOf(trace);
        }
    }

    /**
     * Sends {@code message} on a bounded queue, retrying every {@link #POLL_MS}
     * while the run is active so a full queue never drops a message and {@link #stop()}
     * never deadlocks (SPEC.md, C1, C2, section 3.4).
     */
    public <T> boolean send(BlockingQueue<T> to, T message) {
        Objects.requireNonNull(to, "to");
        Objects.requireNonNull(message, "message");
        try {
            while (!stopped()) {
                if (to.offer(message, POLL_NANOS, TimeUnit.NANOSECONDS)) {
                    return true;
                }
            }
            return false;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            if (!stopped()) {
                fail(e);
            }
            return false;
        }
    }

    /**
     * Polls a queue for at most {@link #POLL_NANOS}. Returns {@link Optional#empty()}
     * on timeout, or records an unexpected interrupt via {@link #fail(Throwable)} if
     * the run is still active.
     */
    public <T> Optional<T> poll(BlockingQueue<T> from) {
        return poll(from, POLL_NANOS);
    }

    /**
     * Polls a queue for at most {@code min(maxWaitNanos, POLL_NANOS)} nanoseconds.
     * Returns {@link Optional#empty()} on timeout, or records an unexpected interrupt
     * via {@link #fail(Throwable)} if the run is still active.
     */
    public <T> Optional<T> poll(BlockingQueue<T> from, long maxWaitNanos) {
        Objects.requireNonNull(from, "from");
        long wait = Math.max(0L, Math.min(maxWaitNanos, POLL_NANOS));
        try {
            return Optional.ofNullable(from.poll(wait, TimeUnit.NANOSECONDS));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            if (!stopped()) {
                fail(e);
            }
            return Optional.empty();
        }
    }

    /** Non-blocking poll of {@code from}, returning {@link Optional#empty()} when none is queued. */
    public static <T> Optional<T> pollNow(BlockingQueue<T> from) {
        Objects.requireNonNull(from, "from");
        return Optional.ofNullable(from.poll());
    }

    /** Creates a new bounded FIFO queue of capacity {@link #QUEUE} (SPEC.md, C1). */
    public static <T> BlockingQueue<T> queue() {
        return new ArrayBlockingQueue<>(QUEUE);
    }

    /**
     * Computes a monotonic deadline {@code ms} milliseconds from now.
     * Call this <em>after</em> logging {@code StartTimer(ms)} so no timer ever
     * fires earlier than an {@code after} bound (TEST.md, section 3.4).
     */
    public static long deadlineInMs(long ms) {
        return System.nanoTime() + Math.multiplyExact(ms, FINE_PER_MS);
    }

    /** Returns nanoseconds remaining until {@code deadlineNanos} (negative or zero if due). */
    public static long remainingNanos(long deadlineNanos) {
        return deadlineNanos - System.nanoTime();
    }

    /** Starts a dedicated OS thread with the given name and task. */
    public static Thread startThread(String name, Runnable task) {
        Objects.requireNonNull(name, "name");
        Objects.requireNonNull(task, "task");
        Thread thread = new Thread(task, name);
        thread.start();
        return thread;
    }

    /**
     * Single-timer deadline helper for a controller thread (SPEC.md, D15; TEST.md, section 3.4).
     *
     * <p>Call {@link #startMs(long)} <em>after</em> logging {@code StartTimer(ms)}; starting a
     * timer replaces any running deadline, {@link #stop()} clears any active deadline so a
     * stopped timer never fires, and {@link #nextInput} clears an expired deadline before
     * returning {@code timeoutInput}.
     */
    static final class ControllerTimer {
        private boolean active;
        private long deadlineNanos;

        void startMs(long ms) {
            deadlineNanos = deadlineInMs(ms);
            active = true;
        }

        void stop() {
            active = false;
        }

        <T> Optional<T> nextInput(RunContext context, BlockingQueue<T> inbox, T timeoutInput) {
            Objects.requireNonNull(context, "context");
            Objects.requireNonNull(inbox, "inbox");
            Objects.requireNonNull(timeoutInput, "timeoutInput");
            if (active) {
                long remaining = remainingNanos(deadlineNanos);
                if (remaining <= 0L) {
                    active = false;
                    return Optional.of(timeoutInput);
                }
                return context.poll(inbox, remaining);
            }
            return context.poll(inbox);
        }
    }

    /**
     * Event yielded by {@link PendingMovements#nextEvent}: either an inbox message
     * or a due-time movement completion.
     */
    sealed interface HardwareEvent<I, M> {
        record Message<I, M>(I message) implements HardwareEvent<I, M> {
            public Message {
                Objects.requireNonNull(message, "message");
            }
        }

        record Completed<I, M>(M target) implements HardwareEvent<I, M> {
            public Completed {
                Objects.requireNonNull(target, "target");
            }
        }
    }

    /**
     * Tracks non-blocking fake-hardware movements as nanosecond due times with
     * optional 1-based stuck-movement fault injection (SPEC.md, AS10, section 3.1;
     * TEST.md, section 3.1).
     *
     * <p>Non-stuck movements are kept in FIFO order so a later stuck command never
     * cancels an already-in-flight non-stuck movement. Already-queued inbox messages
     * are always delivered before emitting any due-time confirmation.
     */
    static final class PendingMovements<M> {
        private record Pending<M>(M target, long dueNanos) {}

        private final long travelMs;
        private final OptionalInt stuckMovement;
        private final Deque<Pending<M>> pending = new ArrayDeque<>();
        private int movementCount;

        PendingMovements(long travelMs, OptionalInt stuckMovement) {
            if (travelMs < 0L) {
                throw new IllegalArgumentException("travelMs must be non-negative: " + travelMs);
            }
            Objects.requireNonNull(stuckMovement, "stuckMovement");
            if (stuckMovement.isPresent() && stuckMovement.getAsInt() < 1) {
                throw new IllegalArgumentException(
                        "stuckMovement must be >= 1 when present: " + stuckMovement.getAsInt());
            }
            this.travelMs = travelMs;
            this.stuckMovement = stuckMovement;
        }

        void start(M target) {
            Objects.requireNonNull(target, "target");
            movementCount++;
            if (stuckMovement.isPresent() && movementCount == stuckMovement.getAsInt()) {
                return;
            }
            pending.addLast(new Pending<>(target, deadlineInMs(travelMs)));
        }

        <I> Optional<HardwareEvent<I, M>> nextEvent(RunContext context, BlockingQueue<I> inbox) {
            Objects.requireNonNull(context, "context");
            Objects.requireNonNull(inbox, "inbox");

            Optional<I> queued = pollNow(inbox);
            if (queued.isPresent()) {
                return Optional.of(new HardwareEvent.Message<>(queued.get()));
            }

            if (!pending.isEmpty()) {
                Pending<M> earliest = pending.getFirst();
                long remaining = remainingNanos(earliest.dueNanos());
                if (remaining <= 0L) {
                    pending.removeFirst();
                    return Optional.of(new HardwareEvent.Completed<>(earliest.target()));
                }
                return context.poll(inbox, remaining).map(HardwareEvent.Message::new);
            }

            return context.poll(inbox).map(HardwareEvent.Message::new);
        }
    }

    /**
     * Joins every thread in {@code threads} uninterruptibly until all have terminated,
     * restoring the caller's interrupt flag afterwards if interrupted (SPEC.md, section 3.4).
     */
    public static void joinAll(List<Thread> threads) {
        Objects.requireNonNull(threads, "threads");
        boolean interrupted = false;
        for (Thread thread : threads) {
            boolean joined = false;
            while (!joined) {
                try {
                    thread.join();
                    joined = true;
                } catch (InterruptedException e) {
                    interrupted = true;
                }
            }
        }
        if (interrupted) {
            Thread.currentThread().interrupt();
        }
    }
}
