package liftbridge;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;

import liftbridge.Messages.Barriers;
import liftbridge.Messages.Entry;
import liftbridge.Messages.RoadHardwareIn;
import liftbridge.Messages.RoadIn;

/**
 * Deterministic unit tests for {@link RunContext} interrupt handling,
 * {@link RunContext.ControllerTimer}, {@link RunContext.PendingMovements},
 * and fake-hardware configuration validation.
 *
 * <p>Verifies: C1, C2, D8, D15, AS10
 */
class RunContextTest {
    @Test
    void traceReturnsImmutableSnapshotWithNonDecreasingTimestamps() {
        // Verifies: D8
        RunContext context = new RunContext();
        context.log(new Entry.RoadInput(RoadIn.SpanOccupied));
        context.log(new Entry.RoadInput(RoadIn.SpanClear));

        List<RunContext.Logged> snapshot = context.trace();
        assertEquals(2, snapshot.size());
        assertTrue(snapshot.get(0).elapsedNanos() <= snapshot.get(1).elapsedNanos());
        assertThrows(
                UnsupportedOperationException.class,
                () -> snapshot.add(new RunContext.Logged(0L, new Entry.RoadInput(RoadIn.Timeout))));
    }

    @Test
    void pollInterruptWhileActiveRecordsFailureAndStopsRun() {
        // Verifies: C1, C2
        RunContext context = new RunContext();
        BlockingQueue<RoadIn> inbox = RunContext.queue();

        try {
            Thread.currentThread().interrupt();
            Optional<RoadIn> polled = context.poll(inbox);
            assertTrue(polled.isEmpty());
            assertTrue(context.stopped());
            assertTrue(Thread.interrupted());

            IllegalStateException ex = assertThrows(IllegalStateException.class, context::throwIfFailed);
            assertInstanceOf(InterruptedException.class, ex.getCause());
        } finally {
            Thread.interrupted();
        }
    }

    @Test
    void sendInterruptWhileActiveRecordsFailureAndStopsRun() throws InterruptedException {
        // Verifies: C1, C2
        RunContext context = new RunContext();
        BlockingQueue<RoadIn> full = new ArrayBlockingQueue<>(1);
        full.put(RoadIn.SpanOccupied);

        try {
            Thread.currentThread().interrupt();
            boolean sent = context.send(full, RoadIn.SpanClear);
            assertFalse(sent);
            assertTrue(context.stopped());
            assertTrue(Thread.interrupted());

            IllegalStateException ex = assertThrows(IllegalStateException.class, context::throwIfFailed);
            assertInstanceOf(InterruptedException.class, ex.getCause());
        } finally {
            Thread.interrupted();
        }
    }

    @Test
    void pollAndSendInterruptAfterStopDoesNotRecordFailure() throws InterruptedException {
        // Verifies: C2
        RunContext context = new RunContext();
        BlockingQueue<RoadIn> empty = RunContext.queue();
        BlockingQueue<RoadIn> full = new ArrayBlockingQueue<>(1);
        full.put(RoadIn.SpanOccupied);
        context.stop();

        try {
            Thread.currentThread().interrupt();
            assertTrue(context.poll(empty).isEmpty());
            assertTrue(Thread.interrupted());

            Thread.currentThread().interrupt();
            assertFalse(context.send(full, RoadIn.SpanClear));
            assertDoesNotThrow(context::throwIfFailed);
        } finally {
            Thread.interrupted();
        }
    }

    @Test
    void joinAllWaitsUninterruptiblyAndRestoresInterruptFlag() throws InterruptedException {
        // Verifies: C1, C2
        CountDownLatch started = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        Thread worker = RunContext.startThread("test-join-worker", () -> {
            started.countDown();
            try {
                boolean ignored = release.await(30L, TimeUnit.MILLISECONDS);
                assertFalse(ignored);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });

        try {
            assertTrue(started.await(500L, TimeUnit.MILLISECONDS));
            Thread.currentThread().interrupt();
            RunContext.joinAll(List.of(worker));
            assertFalse(worker.isAlive(), "joinAll must not return while a worker thread is still alive");
            assertTrue(Thread.interrupted(), "joinAll must restore the caller's interrupt flag");
        } finally {
            release.countDown();
            Thread.interrupted();
            RunContext.joinAll(List.of(worker));
        }
    }

    @Test
    void controllerTimerFiresOnceStopsCleanlyAndReplacesDeadline() {
        // Verifies: D15
        RunContext context = new RunContext();
        BlockingQueue<RoadIn> inbox = RunContext.queue();
        RunContext.ControllerTimer timer = new RunContext.ControllerTimer();

        // Due timer fires Timeout once and clears itself.
        timer.startMs(0L);
        assertEquals(Optional.of(RoadIn.Timeout), timer.nextInput(context, inbox, RoadIn.Timeout));
        assertEquals(Optional.empty(), timer.nextInput(context, inbox, RoadIn.Timeout));

        // StopTimer clears an active deadline so it never fires.
        timer.startMs(0L);
        timer.stop();
        assertEquals(Optional.empty(), timer.nextInput(context, inbox, RoadIn.Timeout));

        // A later StartTimer replaces an earlier running deadline.
        timer.startMs(0L);
        timer.startMs(60_000L);
        assertEquals(Optional.empty(), timer.nextInput(context, inbox, RoadIn.Timeout));
    }

    @Test
    void pendingMovementsDeliversQueuedInboxMessageBeforeDueConfirmation() throws InterruptedException {
        // Verifies: AS10
        RunContext context = new RunContext();
        BlockingQueue<RoadHardwareIn> inbox = RunContext.queue();
        RunContext.PendingMovements<Barriers> movements =
                new RunContext.PendingMovements<>(0L, OptionalInt.empty());

        movements.start(Barriers.Down);
        inbox.put(new RoadHardwareIn.Enter());

        Optional<RunContext.HardwareEvent<RoadHardwareIn, Barriers>> first = movements.nextEvent(context, inbox);
        assertEquals(Optional.of(new RunContext.HardwareEvent.Message<>(new RoadHardwareIn.Enter())), first);

        Optional<RunContext.HardwareEvent<RoadHardwareIn, Barriers>> second = movements.nextEvent(context, inbox);
        assertEquals(Optional.of(new RunContext.HardwareEvent.Completed<>(Barriers.Down)), second);
    }

    @Test
    void pendingMovementsStuckCommandDoesNotCancelInFlightNonStuckMovement() {
        // Verifies: C2
        RunContext context = new RunContext();
        BlockingQueue<RoadHardwareIn> inbox = RunContext.queue();
        RunContext.PendingMovements<Barriers> movements =
                new RunContext.PendingMovements<>(0L, OptionalInt.of(2));

        // Movement 1 is non-stuck; movement 2 is stuck while movement 1 is still pending.
        movements.start(Barriers.Down);
        movements.start(Barriers.Up);

        Optional<RunContext.HardwareEvent<RoadHardwareIn, Barriers>> first = movements.nextEvent(context, inbox);
        assertEquals(Optional.of(new RunContext.HardwareEvent.Completed<>(Barriers.Down)), first);

        Optional<RunContext.HardwareEvent<RoadHardwareIn, Barriers>> second = movements.nextEvent(context, inbox);
        assertEquals(Optional.empty(), second);
    }

    @Test
    void hardwareConfigsValidateOptionalIntStuckMovement() {
        assertEquals(OptionalInt.empty(), RoadHardware.Config.DEFAULT.stuckMovement());
        assertEquals(OptionalInt.empty(), SpanHardware.Config.DEFAULT.stuckMovement());
        assertEquals(OptionalInt.of(1), new RoadHardware.Config(0L, OptionalInt.of(1)).stuckMovement());
        assertEquals(OptionalInt.of(2), new SpanHardware.Config(0L, OptionalInt.of(2)).stuckMovement());

        assertThrows(
                IllegalArgumentException.class,
                () -> assertNotNull(new RoadHardware.Config(0L, OptionalInt.of(0))));
        assertThrows(
                IllegalArgumentException.class,
                () -> assertNotNull(new RoadHardware.Config(0L, OptionalInt.of(-1))));
        assertThrows(
                IllegalArgumentException.class,
                () -> assertNotNull(new SpanHardware.Config(0L, OptionalInt.of(0))));
        assertThrows(
                IllegalArgumentException.class,
                () -> assertNotNull(new SpanHardware.Config(0L, OptionalInt.of(-1))));
    }
}
