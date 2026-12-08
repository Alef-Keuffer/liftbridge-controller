package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;

import liftbridge.Messages.Light;
import liftbridge.Messages.RiverHardwareIn;
import liftbridge.Messages.RiverIn;
import liftbridge.Messages.RiverReply;
import liftbridge.Messages.RoadHardwareIn;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.RoadReply;

/**
 * Mandatory TEST.md Criterion 1 deterministic fake-hardware unit tests, plus
 * basic Bridge lifecycle verification.
 *
 * <p>Verifies: AS1, AS2, D12, D17, C1, C2, D4
 */
class HardwareTest {
    private static <T> T take(BlockingQueue<T> queue) throws InterruptedException {
        T msg = queue.poll(500L, TimeUnit.MILLISECONDS);
        assertNotNull(msg, "Expected message within timeout");
        return msg;
    }

    @Test
    void riverHardwareChannelCountReportsOccupiedOnceAndClearOnlyOnLastLeave() throws InterruptedException {
        // Verifies: D12, D17
        RunContext context = new RunContext();
        BlockingQueue<RiverHardwareIn> inbox = RunContext.queue();
        BlockingQueue<RiverIn> toRiver = RunContext.queue();
        BlockingQueue<RiverReply> toBoats = RunContext.queue();

        Thread hw = RunContext.startThread("test-river-hw", () -> RiverHardware.run(inbox, toRiver, toBoats, context));
        try {
            inbox.put(new RiverHardwareIn.Arrive());
            inbox.put(new RiverHardwareIn.Arrive());
            inbox.put(new RiverHardwareIn.Signal(Light.Green));
            assertEquals(RiverReply.Green, take(toBoats));
            assertEquals(RiverIn.ApproachOccupied, take(toRiver));
            assertNull(toRiver.poll());

            // First Pass: boat 1 enters channel (0 -> 1); boat 2 remains at approach (2 -> 1).
            inbox.put(new RiverHardwareIn.Pass());
            assertEquals(RiverReply.Passed, take(toBoats));
            assertEquals(RiverIn.ChannelOccupied, take(toRiver));
            assertNull(toRiver.poll());

            // Second Pass while green: boat 2 leaves approach (1 -> 0) and enters channel (1 -> 2).
            inbox.put(new RiverHardwareIn.Pass());
            assertEquals(RiverReply.Passed, take(toBoats));
            assertEquals(RiverIn.ApproachClear, take(toRiver));
            assertNull(toRiver.poll());

            // First Leave: channel count 2 -> 1, so nothing sent to river controller.
            inbox.put(new RiverHardwareIn.Leave());
            inbox.put(new RiverHardwareIn.Signal(Light.Green));
            assertEquals(RiverReply.Green, take(toBoats));
            assertNull(toRiver.poll());

            // Second Leave: channel count 1 -> 0, so ChannelClear is sent once.
            inbox.put(new RiverHardwareIn.Leave());
            inbox.put(new RiverHardwareIn.Signal(Light.Green));
            assertEquals(RiverReply.Green, take(toBoats));
            assertEquals(RiverIn.ChannelClear, take(toRiver));
            assertNull(toRiver.poll());
        } finally {
            context.stop();
            RunContext.joinAll(List.of(hw));
        }
    }

    @Test
    void roadHardwareChecksRoadLightOnEnter() throws InterruptedException {
        // Verifies: AS1
        RunContext context = new RunContext();
        BlockingQueue<RoadHardwareIn> inbox = RunContext.queue();
        BlockingQueue<RoadIn> toRoad = RunContext.queue();
        BlockingQueue<RoadReply> toCars = RunContext.queue();

        Thread hw = RunContext.startThread(
                "test-road-hw",
                () -> RoadHardware.run(RoadHardware.Config.DEFAULT, inbox, toRoad, toCars, context));
        try {
            // Light(Red) then Enter -> Stopped, nothing to road controller, car count stays 0.
            inbox.put(new RoadHardwareIn.Light(Light.Red));
            assertEquals(RoadReply.Red, take(toCars));
            inbox.put(new RoadHardwareIn.Enter());
            assertEquals(RoadReply.Stopped, take(toCars));
            assertNull(toRoad.poll());

            // Light(Green) then Enter -> Entered and SpanOccupied (0 -> 1).
            inbox.put(new RoadHardwareIn.Light(Light.Green));
            assertEquals(RoadReply.Green, take(toCars));
            inbox.put(new RoadHardwareIn.Enter());
            assertEquals(RoadReply.Entered, take(toCars));
            assertEquals(RoadIn.SpanOccupied, take(toRoad));
            assertNull(toRoad.poll());

            // Leave -> SpanClear (1 -> 0), confirming the Stopped Enter did not increment count.
            inbox.put(new RoadHardwareIn.Leave());
            inbox.put(new RoadHardwareIn.Light(Light.Red));
            assertEquals(RoadReply.Red, take(toCars));
            assertEquals(RoadIn.SpanClear, take(toRoad));
            assertNull(toRoad.poll());
        } finally {
            context.stop();
            RunContext.joinAll(List.of(hw));
        }
    }

    @Test
    void riverHardwareChecksBoatSignalOnPass() throws InterruptedException {
        // Verifies: AS2, D17
        RunContext context = new RunContext();
        BlockingQueue<RiverHardwareIn> inbox = RunContext.queue();
        BlockingQueue<RiverIn> toRiver = RunContext.queue();
        BlockingQueue<RiverReply> toBoats = RunContext.queue();

        Thread hw = RunContext.startThread("test-river-hw", () -> RiverHardware.run(inbox, toRiver, toBoats, context));
        try {
            // Arrive + Signal(Red) + Pass -> Stopped, no ApproachClear, no ChannelOccupied.
            inbox.put(new RiverHardwareIn.Arrive());
            inbox.put(new RiverHardwareIn.Signal(Light.Red));
            assertEquals(RiverReply.Red, take(toBoats));
            assertEquals(RiverIn.ApproachOccupied, take(toRiver));
            assertEquals(RiverIn.SignalRed, take(toRiver));

            inbox.put(new RiverHardwareIn.Pass());
            assertEquals(RiverReply.Stopped, take(toBoats));
            assertNull(toRiver.poll());

            // Confirm both counts were unchanged: after Signal(Green), Pass transitions approach 1 -> 0
            // and channel 0 -> 1 in one step.
            inbox.put(new RiverHardwareIn.Signal(Light.Green));
            assertEquals(RiverReply.Green, take(toBoats));
            inbox.put(new RiverHardwareIn.Pass());
            assertEquals(RiverReply.Passed, take(toBoats));
            assertEquals(RiverIn.ApproachClear, take(toRiver));
            assertEquals(RiverIn.ChannelOccupied, take(toRiver));
            assertNull(toRiver.poll());
        } finally {
            context.stop();
            RunContext.joinAll(List.of(hw));
        }
    }

    @Test
    void bridgeStartsAndStopsAllThreadsCleanly() {
        // Verifies: C1, C2, D4
        RunContext context = new RunContext();
        Bridge bridge = Bridge.start(Timing.SPEC.faster(10L), Bridge.HardwareConfig.DEFAULT, context);
        try {
            assertEquals(true, bridge.enter());
        } finally {
            bridge.stop();
        }
        assertEquals(true, context.stopped());
    }
}
