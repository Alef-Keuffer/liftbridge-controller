package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import liftbridge.Messages.Barriers;
import liftbridge.Messages.Entry;
import liftbridge.Messages.Light;
import liftbridge.Messages.Motion;
import liftbridge.Messages.RiverOut;
import liftbridge.Messages.RiverReply;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.RoadOut;
import liftbridge.Messages.RoadReply;
import liftbridge.Messages.Side;
import liftbridge.Messages.SpanIn;
import liftbridge.Messages.SpanOut;
import org.junit.jupiter.api.Test;

/**
 * Deterministic unit tests for {@link SimulationVisualizer} and {@link BridgeConsole}.
 *
 * <p>Verifies: J1, J2, E2, E3, P11, P12, AS1, AS3, D3, D6, D8, D9, D14, S1, S18, S19
 */
class SimulationVisualizerTest {

    @Test
    void rendersOpeningLifecycleWithAlignedAsciiBridge() {
        List<String> lines = new ArrayList<>();
        SimulationVisualizer visualizer = new SimulationVisualizer(
                lines::add, new SimulationVisualizer.Options(true, false, false));

        Scenario scenario = Scenario.parse("""
                car 1 at 0
                boat 1 at 10000
                """);
        visualizer.printHeader("s1_main", scenario, 10L);

        // Rest state: span down, road light green, barriers up, boat signal red.
        List<String> restDiagram = visualizer.renderDiagram(0L);
        assertEquals(6, restDiagram.size());
        assertTrue(restDiagram.get(1).contains("Road light   : GREEN"));
        assertTrue(restDiagram.get(2).contains("Barriers     : UP"));
        assertTrue(restDiagram.get(3).contains("Span position: DOWN  (Holder: Road)"));
        assertTrue(restDiagram.get(4).contains("Boat signal  : RED"));
        assertDiagramBoxBordersAligned(restDiagram);

        // Car enters and leaves.
        visualizer.onCarArrive(0L, 1, true);
        visualizer.onCarReply(0L, 1, RoadReply.Entered);
        List<String> carOnSpan = visualizer.renderDiagram(0L);
        assertTrue(carOnSpan.get(3).contains("[Car 1]"));
        assertDiagramBoxBordersAligned(carOnSpan);

        visualizer.onCarLeave(5_000L, 1);

        // Boat arrives, road closes, span rises, boat passes.
        visualizer.onBoatArrive(10_000L, 1);
        visualizer.onTraceEntry(10_000L, new Entry.RoadOutput(new RoadOut.Light(Light.Red)));
        visualizer.onTraceEntry(10_000L, new Entry.RoadOutput(new RoadOut.Barriers(Barriers.Down)));
        List<String> closingDiagram = visualizer.renderDiagram(10_000L);
        assertTrue(closingDiagram.get(2).contains("Barriers     : GOING DOWN"));
        assertDiagramBoxBordersAligned(closingDiagram);

        visualizer.onTraceEntry(14_000L, new Entry.RoadInput(RoadIn.BarriersDown));
        visualizer.onTraceEntry(14_000L, new Entry.RoadOutput(new RoadOut.Release()));
        visualizer.onTraceEntry(14_000L, new Entry.SpanOutput(new SpanOut.Motor(Motion.Raise)));

        List<String> risingDiagram = visualizer.renderDiagram(14_000L);
        assertTrue(risingDiagram.get(2).contains("[  RISING   ]"));
        assertTrue(risingDiagram.get(3).contains("Span position: RISING  (Holder: None)"));
        assertTrue(risingDiagram.get(4).contains("<Boat 1>"));
        assertDiagramBoxBordersAligned(risingDiagram);

        visualizer.onTraceEntry(29_000L, new Entry.SpanInput(new SpanIn.Raised()));
        visualizer.onTraceEntry(29_000L, new Entry.SpanOutput(new SpanOut.Granted(Side.River)));
        visualizer.onTraceEntry(29_000L, new Entry.RiverOutput(new RiverOut.Signal(Light.Green)));
        visualizer.onBoatReply(34_000L, 1, RiverReply.Passed);

        List<String> raisedWithBoat = visualizer.renderDiagram(34_000L);
        assertTrue(raisedWithBoat.get(1).contains("|=====================|"));
        assertTrue(raisedWithBoat.get(3).contains("Span position: RAISED  (Holder: River)"));
        assertTrue(raisedWithBoat.get(4).contains("<Boat 1>"));
        assertTrue(raisedWithBoat.get(4).contains("Boat signal  : GREEN"));
        assertDiagramBoxBordersAligned(raisedWithBoat);

        assertTrue(lines.stream().anyMatch(line -> line.contains("Car 1 enters the span")));
        assertTrue(lines.stream().anyMatch(line -> line.contains("Barriers -> going down...")));
        assertTrue(lines.stream().anyMatch(line -> line.contains("Span motor -> RISING...")));
        assertTrue(lines.stream().anyMatch(line -> line.contains("Boat 1 passes boat signal into the channel")));
        assertTrue(lines.stream().anyMatch(line -> line.contains("Out(Span, Motor(Raise))")));
    }

    @Test
    void narratesWaitingCarRetryingOnGreenRoadLight() {
        List<String> lines = new ArrayList<>();
        SimulationVisualizer visualizer = new SimulationVisualizer(
                lines::add, new SimulationVisualizer.Options(true, false, false));

        visualizer.onTraceEntry(10_000L, new Entry.RoadOutput(new RoadOut.Light(Light.Red)));
        visualizer.onCarArrive(12_000L, 2, false);
        assertTrue(visualizer.renderDiagram(12_000L).get(3).contains("[C2]"));

        visualizer.onTraceEntry(55_000L, new Entry.RoadOutput(new RoadOut.Light(Light.Green)));
        visualizer.onWaitingCarEnter(55_000L, 2);
        assertTrue(lines.stream().anyMatch(
                line -> line.contains("Car 2 sees green road light -> tries to enter")));
    }

    @Test
    void omitsTimersAndReceivedCopiesUnlessVerbose() {
        List<String> concise = new ArrayList<>();
        SimulationVisualizer defaultVis = new SimulationVisualizer(
                concise::add, new SimulationVisualizer.Options(false, false, false));

        Entry timer = new Entry.RoadOutput(new RoadOut.StartTimer(5_000L));
        Entry receivedCopy = new Entry.RoadInput(RoadIn.Revoke);
        defaultVis.onTraceEntry(1_000L, timer);
        defaultVis.onTraceEntry(1_000L, receivedCopy);
        assertTrue(concise.isEmpty());

        List<String> verbose = new ArrayList<>();
        SimulationVisualizer verboseVis = new SimulationVisualizer(
                verbose::add, new SimulationVisualizer.Options(false, true, false));
        verboseVis.onTraceEntry(1_000L, timer);
        verboseVis.onTraceEntry(1_000L, receivedCopy);
        assertEquals(2, verbose.size());
        assertTrue(verbose.get(0).contains("StartTimer(5000)"));
        assertTrue(verbose.get(1).contains("In(Road, Revoke)"));
    }

    @Test
    void rendersAlarmBannerOnRoadOrSpanFaultAndKeepsFaultAfterLateConfirmation() {
        List<String> lines = new ArrayList<>();
        SimulationVisualizer visualizer = new SimulationVisualizer(
                lines::add, new SimulationVisualizer.Options(true, false, false));

        visualizer.onTraceEntry(14_000L, new Entry.SpanOutput(new SpanOut.Motor(Motion.Raise)));
        visualizer.onTraceEntry(34_000L, new Entry.SpanOutput(new SpanOut.Alarm()));

        List<String> faultDiagram = visualizer.renderDiagram(34_000L);
        assertTrue(faultDiagram.get(2).contains("[!! STUCK !!]"));
        assertTrue(faultDiagram.get(2).contains("!! SPAN ALARM !!"));
        assertTrue(faultDiagram.get(3).contains("Span position: RISING (FAULT)"));
        assertTrue(faultDiagram.get(5).contains("ALARM: SPAN"));
        assertDiagramBoxBordersAligned(faultDiagram);

        // Late confirmation (S19): span position updates to RAISED while latched FAULT stays visible.
        visualizer.onTraceEntry(39_000L, new Entry.SpanInput(new SpanIn.Raised()));
        List<String> lateConfirmDiagram = visualizer.renderDiagram(39_000L);
        assertTrue(lateConfirmDiagram.get(3).contains("Span position: RAISED (FAULT)"));
        assertTrue(lateConfirmDiagram.get(5).contains("ALARM: SPAN"));
        assertDiagramBoxBordersAligned(lateConfirmDiagram);
    }

    @Test
    void parsesBridgeConsoleArgumentsAndResolvesScenarios() {
        BridgeConsole.Config cfg = BridgeConsole.parseArgs(
                new String[] {"s1_main", "--speed", "5", "--steps-only", "--verbose", "--no-color"},
                true);
        assertEquals(List.of("s1_main"), cfg.targets());
        assertEquals(5L, cfg.speed());
        assertFalse(cfg.visualOptions().showDiagram());
        assertTrue(cfg.visualOptions().verbose());
        assertFalse(cfg.visualOptions().color());

        assertThrows(
                IllegalArgumentException.class,
                () -> BridgeConsole.parseArgs(new String[] {"--speed", "3"}, false));
        assertThrows(
                IllegalArgumentException.class,
                () -> BridgeConsole.parseArgs(new String[] {"--unknown-flag"}, false));

        Path scenariosDir = Path.of("..", "scenarios");
        Optional<Path> resolved = BridgeConsole.resolveScenarioPath("s1_main", scenariosDir);
        assertTrue(resolved.isPresent());
        assertEquals("s1_main.txt", Scenario.fileName(resolved.get()));
    }

    private static void assertDiagramBoxBordersAligned(List<String> diagram) {
        int borderEnd = diagram.get(0).indexOf('+', 3);
        assertTrue(borderEnd > 0, "Top border must close with '+'");
        for (int row = 1; row <= 4; row++) {
            assertEquals(
                    '|',
                    diagram.get(row).charAt(borderEnd),
                    "Row " + row + " right box border misaligned: " + diagram.get(row));
        }
        assertEquals(borderEnd, diagram.get(5).indexOf('+', 3));
    }
}
