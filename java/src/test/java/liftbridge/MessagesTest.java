package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;

import org.junit.jupiter.api.Test;

import liftbridge.Messages.Barriers;
import liftbridge.Messages.Entry;
import liftbridge.Messages.Light;
import liftbridge.Messages.Motion;
import liftbridge.Messages.RiverIn;
import liftbridge.Messages.RiverOut;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.RoadOut;
import liftbridge.Messages.Side;
import liftbridge.Messages.SpanIn;
import liftbridge.Messages.SpanOut;

/**
 * Verifies all 42 log strings and received-copy classification from SPEC.md, section 3.1.
 *
 * <p>Verifies: D8
 */
class MessagesTest {
    private record Case(Entry entry, String expectedText, boolean expectedReceivedCopy) {}

    @Test
    void formatsAll42LogStringsAndIdentifiesReceivedCopies() {
        List<Case> cases = List.of(
                // Road In (7)
                new Case(new Entry.RoadInput(RoadIn.SpanOccupied), "In(Road, SpanOccupied)", false),
                new Case(new Entry.RoadInput(RoadIn.SpanClear), "In(Road, SpanClear)", false),
                new Case(new Entry.RoadInput(RoadIn.BarriersDown), "In(Road, BarriersDown)", false),
                new Case(new Entry.RoadInput(RoadIn.BarriersUp), "In(Road, BarriersUp)", false),
                new Case(new Entry.RoadInput(RoadIn.Revoke), "In(Road, Revoke)", true),
                new Case(new Entry.RoadInput(RoadIn.Granted), "In(Road, Granted)", true),
                new Case(new Entry.RoadInput(RoadIn.Timeout), "In(Road, Timeout)", false),

                // Road Out (8)
                new Case(new Entry.RoadOutput(new RoadOut.Light(Light.Red)), "Out(Road, Light(Red))", false),
                new Case(new Entry.RoadOutput(new RoadOut.Light(Light.Green)), "Out(Road, Light(Green))", false),
                new Case(new Entry.RoadOutput(new RoadOut.Barriers(Barriers.Down)), "Out(Road, Barriers(Down))", false),
                new Case(new Entry.RoadOutput(new RoadOut.Barriers(Barriers.Up)), "Out(Road, Barriers(Up))", false),
                new Case(new Entry.RoadOutput(new RoadOut.Alarm()), "Out(Road, Alarm)", false),
                new Case(new Entry.RoadOutput(new RoadOut.Release()), "Out(Road, Release)", false),
                new Case(new Entry.RoadOutput(new RoadOut.StartTimer(5_000L)), "Out(Road, StartTimer(5000))", false),
                new Case(new Entry.RoadOutput(new RoadOut.StopTimer()), "Out(Road, StopTimer)", false),

                // River In (7)
                new Case(new Entry.RiverInput(RiverIn.ApproachOccupied), "In(River, ApproachOccupied)", false),
                new Case(new Entry.RiverInput(RiverIn.ApproachClear), "In(River, ApproachClear)", false),
                new Case(new Entry.RiverInput(RiverIn.ChannelOccupied), "In(River, ChannelOccupied)", false),
                new Case(new Entry.RiverInput(RiverIn.ChannelClear), "In(River, ChannelClear)", false),
                new Case(new Entry.RiverInput(RiverIn.SignalRed), "In(River, SignalRed)", false),
                new Case(new Entry.RiverInput(RiverIn.Granted), "In(River, Granted)", true),
                new Case(new Entry.RiverInput(RiverIn.Timeout), "In(River, Timeout)", false),

                // River Out (6)
                new Case(new Entry.RiverOutput(new RiverOut.Signal(Light.Green)), "Out(River, Signal(Green))", false),
                new Case(new Entry.RiverOutput(new RiverOut.Signal(Light.Red)), "Out(River, Signal(Red))", false),
                new Case(new Entry.RiverOutput(new RiverOut.Request()), "Out(River, Request)", false),
                new Case(new Entry.RiverOutput(new RiverOut.Release()), "Out(River, Release)", false),
                new Case(new Entry.RiverOutput(new RiverOut.StartTimer(20_000L)), "Out(River, StartTimer(20000))", false),
                new Case(new Entry.RiverOutput(new RiverOut.StopTimer()), "Out(River, StopTimer)", false),

                // Span In (6)
                new Case(new Entry.SpanInput(new SpanIn.Request()), "In(Span, Request)", true),
                new Case(new Entry.SpanInput(new SpanIn.Release(Side.Road)), "In(Span, Release(Road))", true),
                new Case(new Entry.SpanInput(new SpanIn.Release(Side.River)), "In(Span, Release(River))", true),
                new Case(new Entry.SpanInput(new SpanIn.Raised()), "In(Span, Raised)", false),
                new Case(new Entry.SpanInput(new SpanIn.Down()), "In(Span, Down)", false),
                new Case(new Entry.SpanInput(new SpanIn.Timeout()), "In(Span, Timeout)", false),

                // Span Out (8)
                new Case(new Entry.SpanOutput(new SpanOut.Motor(Motion.Raise)), "Out(Span, Motor(Raise))", false),
                new Case(new Entry.SpanOutput(new SpanOut.Motor(Motion.Lower)), "Out(Span, Motor(Lower))", false),
                new Case(new Entry.SpanOutput(new SpanOut.Alarm()), "Out(Span, Alarm)", false),
                new Case(new Entry.SpanOutput(new SpanOut.Revoke()), "Out(Span, Revoke)", false),
                new Case(new Entry.SpanOutput(new SpanOut.Granted(Side.River)), "Out(Span, Granted(River))", false),
                new Case(new Entry.SpanOutput(new SpanOut.Granted(Side.Road)), "Out(Span, Granted(Road))", false),
                new Case(new Entry.SpanOutput(new SpanOut.StartTimer(20_000L)), "Out(Span, StartTimer(20000))", false),
                new Case(new Entry.SpanOutput(new SpanOut.StopTimer()), "Out(Span, StopTimer)", false));

        assertEquals(42, cases.size());

        long receivedCopies = 0;
        for (Case testCase : cases) {
            assertEquals(testCase.expectedText(), testCase.entry().format());
            assertEquals(testCase.expectedText(), testCase.entry().toString());
            assertEquals(testCase.expectedReceivedCopy(), testCase.entry().isReceivedCopy(), testCase.expectedText());
            if (testCase.entry().isReceivedCopy()) {
                receivedCopies++;
            }
        }
        assertEquals(6, receivedCopies);
    }
}
