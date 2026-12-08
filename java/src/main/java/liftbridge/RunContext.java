package liftbridge;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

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

    /** Snapshot of a finished run's trace and end time in nanoseconds. */
    public record Run(List<Logged> trace, long endNanos) {
        public Run {
            trace = List.copyOf(trace);
        }
    }

    private final long startNanos = System.nanoTime();
    private final List<Logged> trace = new ArrayList<>();
    private long lastLoggedNanos;
    private final AtomicBoolean stop = new AtomicBoolean(false);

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

    /** Returns an immutable snapshot of the event log with the given end timestamp. */
    public Run run(long endNanos) {
        synchronized (trace) {
            return new Run(trace, endNanos);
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
            return false;
        }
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

    /** Polls a queue for at most {@link #POLL_NANOS}. Returns {@code null} on timeout or interrupt. */
    public static <T> T poll(BlockingQueue<T> from) {
        return poll(from, POLL_NANOS);
    }

    /**
     * Polls a queue for at most {@code min(maxWaitNanos, POLL_NANOS)} nanoseconds.
     * Returns {@code null} on timeout or interrupt.
     */
    public static <T> T poll(BlockingQueue<T> from, long maxWaitNanos) {
        Objects.requireNonNull(from, "from");
        long wait = Math.max(0L, Math.min(maxWaitNanos, POLL_NANOS));
        try {
            return from.poll(wait, TimeUnit.NANOSECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /** Starts a dedicated OS thread with the given name and task. */
    public static Thread startThread(String name, Runnable task) {
        Objects.requireNonNull(name, "name");
        Objects.requireNonNull(task, "task");
        Thread thread = new Thread(task, name);
        thread.start();
        return thread;
    }

    /** Joins every thread in {@code threads} until all have terminated. */
    public static void joinAll(List<Thread> threads) {
        Objects.requireNonNull(threads, "threads");
        for (Thread thread : threads) {
            try {
                thread.join();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }
}
