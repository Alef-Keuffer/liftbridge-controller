package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.OptionalLong;
import java.util.stream.Stream;

import liftbridge.Bridge.Stuck;
import liftbridge.Messages.Entry;
import liftbridge.Messages.RiverOut;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.RoadOut;
import liftbridge.Messages.SpanIn;
import liftbridge.Messages.SpanOut;
import org.junit.jupiter.api.Test;

/**
 * Unit tests for {@link Scenario} parsing and {@link ScenarioRunner} timestamp conversion
 * (TEST.md, sections 3.1 and 3.4).
 *
 * <p>Verifies: P11, D9, D14, S18, S19
 */
class ScenarioTest {

    @Test
    void defaultsMatchTestPlan() {
        Scenario s = Scenario.parse("""
                # comment only
                
                car 1 at 0
                """);
        assertEquals(5_000L, s.carCrossMs());
        assertEquals(5_000L, s.boatEnterMs());
        assertEquals(10_000L, s.boatPassMs());
        assertEquals(4_000L, s.barrierTravelMs());
        assertEquals(15_000L, s.spanTravelMs());
        assertEquals(new Stuck.None(), s.stuck());
        assertEquals(1, s.cars().size());
        assertEquals(new Scenario.CarEvent(1, 0L, 0), s.cars().get(0));
        assertTrue(s.boats().isEmpty());
        assertEquals(0L, s.lastScenarioTimeMs());
    }

    @Test
    void parsesParametersEventsAndFileOrder() {
        Scenario s = Scenario.parse("""
                car_cross = 10000 # trailing comment
                boat_enter = 8000
                boat_pass = 12000
                barrier_travel = 4500
                span_travel = 16000
                stuck = span 2
                boat 1 at 5000 turns back at 25000
                car 1 at 5000
                boat 2 at 15000
                """);
        assertEquals(10_000L, s.carCrossMs());
        assertEquals(8_000L, s.boatEnterMs());
        assertEquals(12_000L, s.boatPassMs());
        assertEquals(4_500L, s.barrierTravelMs());
        assertEquals(16_000L, s.spanTravelMs());
        assertEquals(new Stuck.Span(2), s.stuck());
        assertEquals(List.of(new Scenario.CarEvent(1, 5_000L, 1)), s.cars());
        assertEquals(
                List.of(
                        new Scenario.BoatEvent(1, 5_000L, OptionalLong.of(25_000L), 0),
                        new Scenario.BoatEvent(2, 15_000L, OptionalLong.empty(), 2)),
                s.boats());
        assertEquals(25_000L, s.lastScenarioTimeMs());
    }

    @Test
    void allowsLateBarrierAndSpanTravelTimes() {
        // Verifies: P11, D14, S18, S19
        Scenario lateBarriers = Scenario.parse("""
                barrier_travel = 8000
                boat 1 at 0
                """);
        assertTrue(lateBarriers.barrierTravelMs() > Timing.BARRIER_TIME);
        assertEquals(8_000L, lateBarriers.barrierTravelMs());

        Scenario lateSpan = Scenario.parse("""
                span_travel = 25000
                boat 1 at 0
                """);
        assertTrue(lateSpan.spanTravelMs() > Timing.SPAN_TIME);
        assertEquals(25_000L, lateSpan.spanTravelMs());
    }

    @Test
    void parsesAllStuckVariants() {
        assertEquals(new Stuck.None(), Scenario.parse("stuck = none").stuck());
        assertEquals(new Stuck.Barriers(1), Scenario.parse("stuck = barriers 1").stuck());
        assertEquals(new Stuck.Barriers(2), Scenario.parse("stuck = barriers 2").stuck());
        assertEquals(new Stuck.Span(1), Scenario.parse("stuck = span 1").stuck());
        assertEquals(new Stuck.Span(2), Scenario.parse("stuck = span 2").stuck());
    }

    @Test
    void rejectsInvalidSyntax() {
        assertThrows(IllegalArgumentException.class, () -> Scenario.parse("unknown_param = 100"));
        assertThrows(IllegalArgumentException.class, () -> Scenario.parse("car_cross = -1"));
        assertThrows(IllegalArgumentException.class, () -> Scenario.parse("stuck = barriers 3"));
        assertThrows(IllegalArgumentException.class, () -> Scenario.parse("stuck = signal 1"));
        assertThrows(IllegalArgumentException.class, () -> Scenario.parse("car 1 0"));
        assertThrows(IllegalArgumentException.class, () -> Scenario.parse("boat 1 at 1000 turns back at 500"));
        assertThrows(IllegalArgumentException.class, () -> Scenario.parse("train 1 at 0"));
        assertThrows(IllegalArgumentException.class, () -> Scenario.parse("car_cross = 1 = 2"));
    }

    @Test
    void parsesEveryScenarioFileInRepository() throws IOException {
        Path scenariosDir = Path.of("..", "scenarios");
        List<Path> files;
        try (Stream<Path> stream = Files.list(scenariosDir)) {
            files = stream
                    .filter(p -> {
                        String name = fileName(p);
                        return name.endsWith(".txt") && !name.endsWith(".expected.txt");
                    })
                    .sorted()
                    .toList();
        }
        assertEquals(19, files.size(), "Expected all 19 active scenario files in ../scenarios");
        for (Path file : files) {
            Scenario parsed = Scenario.parse(file);
            assertTrue(
                    !parsed.cars().isEmpty() || !parsed.boats().isEmpty(),
                    "Scenario should have at least one car or boat: " + fileName(file));
        }
    }

    private static String fileName(Path path) {
        Path name = path.getFileName();
        return name == null ? "" : name.toString();
    }

    @Test
    void convertsTimestampsByMultiplyingBeforeTruncatingIntegerDivision() {
        // Verifies: D9 (TEST.md, section 3.4)
        assertEquals(0L, ScenarioRunner.toBridgeMs(0L, 10L));
        // 150 us * 10 = 1.5 ms -> truncates to 1 ms (would be 0 if pre-truncated to real ms)
        assertEquals(1L, ScenarioRunner.toBridgeMs(150_000L, 10L));
        // 999.999 us * 10 = 9.99999 ms -> truncates toward zero to 9 ms (not rounded to 10)
        assertEquals(9L, ScenarioRunner.toBridgeMs(999_999L, 10L));
        assertEquals(24_691L, ScenarioRunner.toBridgeMs(1_234_567_890L, 20L));

        // Scenario durations use integer division and do not throw when not divisible by speed.
        assertEquals(500_000_000L, ScenarioRunner.scaleToNanos(5_000L, 10L));
        assertEquals(12_000_000L, ScenarioRunner.scaleToNanos(123L, 10L));
    }

    @Test
    void rescalesStartTimersAndOmitsReceivedCopiesInActualLog() {
        // Verifies: D8, D9 (SPEC.md, section 3.1; TEST.md, section 3.4)
        RunContext.Run run = new RunContext.Run(
                List.of(
                        new RunContext.Logged(150_000L, new Entry.RoadOutput(new RoadOut.StartTimer(500L))),
                        new RunContext.Logged(200_000L, new Entry.SpanInput(new SpanIn.Request())),
                        new RunContext.Logged(300_000L, new Entry.RiverOutput(new RiverOut.StartTimer(2_000L))),
                        new RunContext.Logged(400_000L, new Entry.RoadInput(RoadIn.Revoke)),
                        new RunContext.Logged(999_999L, new Entry.SpanOutput(new SpanOut.StartTimer(2_000L)))),
                1_000_000L);

        String formatted = ScenarioRunner.formatActualLog(run, 10L);
        assertEquals(
                """
                Out(Road, StartTimer(5000))  # 1 ms
                Out(River, StartTimer(20000))  # 3 ms
                Out(Span, StartTimer(20000))  # 9 ms
                """,
                formatted);
    }
}
