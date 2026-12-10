package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

/**
 * System test running every scenario file in {@code ../scenarios} on the real
 * threads and judging the actual logs with {@code ../scenariocheck/scenariocheck.py}
 * (TEST.md, sections 3.1 to 3.4; ADR-0008).
 *
 * <p>Verifies: D8, D9, D10, S1–S3, S5, S7–S21
 */
class BridgeTest {
    static final long SPEED = 10L;
    static final int RACE_RUNS = 10;

    private static final String EXPECTED_SUFFIX = ".expected.txt";
    private static final Path SCENARIOS_DIR = Path.of("..", "scenarios");
    private static final Path SCENARIOCHECK = Path.of("..", "scenariocheck", "scenariocheck.py");
    private static final Path ACTUALS_DIR = Path.of("target", "scenarios");

    @Test
    void everyScenarioFile() throws IOException, InterruptedException {
        resetDir(ACTUALS_DIR);

        List<Path> expectedFiles;
        try (Stream<Path> stream = Files.list(SCENARIOS_DIR)) {
            expectedFiles = stream
                    .filter(p -> Scenario.fileName(p).endsWith(EXPECTED_SUFFIX))
                    .sorted()
                    .toList();
        }
        assertFalse(expectedFiles.isEmpty(), "No *" + EXPECTED_SUFFIX + " files found in " + SCENARIOS_DIR);

        String visualProp = Optional.ofNullable(System.getProperty("bridge.visual"))
                .map(String::trim)
                .orElse("");
        boolean color = System.console() != null && System.getenv("NO_COLOR") == null;

        for (Path expected : expectedFiles) {
            String full = Scenario.fileName(expected);
            String name = full.substring(0, full.length() - EXPECTED_SUFFIX.length());
            Path scenarioPath = SCENARIOS_DIR.resolve(name + ".txt");
            Scenario scenario = Scenario.parse(scenarioPath);
            boolean hasAlternatives = hasAlternatives(expected);
            int runs = hasAlternatives ? RACE_RUNS : 1;

            for (int runIndex = 1; runIndex <= runs; runIndex++) {
                String runLabel = runs > 1 ? name + " (run " + runIndex + "/" + runs + ")" : name;
                Optional<SimulationVisualizer.Options> visualOptions = visualOptionsFor(visualProp, name, color);
                ScenarioRunner.Result result;
                if (visualOptions.isPresent()) {
                    SimulationVisualizer visualizer = new SimulationVisualizer(System.out::println, visualOptions.get());
                    visualizer.printHeader(runLabel, scenario, SPEED);
                    result = ScenarioRunner.run(scenario, SPEED, visualizer);
                    visualizer.printFooter(runLabel, result, SPEED);
                } else {
                    result = ScenarioRunner.run(scenario, SPEED);
                    printRunSummary(runLabel, result);
                }
                String actualLog = ScenarioRunner.formatActualLog(result.trace(), SPEED);
                String outFile = runs > 1
                        ? name + ".run" + runIndex + ".actual.txt"
                        : name + ".actual.txt";
                Files.writeString(ACTUALS_DIR.resolve(outFile), actualLog, StandardCharsets.UTF_8);
                assertFalse(
                        result.timedOut(),
                        "Scenario " + name + " (run " + runIndex + ") exceeded RUN_LIMIT");
            }
        }

        runScenarioCheck();
    }

    private static Optional<SimulationVisualizer.Options> visualOptionsFor(
            String visualProp, String scenarioName, boolean color) {
        if (visualProp.isEmpty() || "false".equalsIgnoreCase(visualProp)) {
            return Optional.empty();
        }
        if ("true".equalsIgnoreCase(visualProp) || "all".equalsIgnoreCase(visualProp)) {
            return Optional.of(new SimulationVisualizer.Options(true, false, color));
        }
        if ("steps".equalsIgnoreCase(visualProp)) {
            return Optional.of(new SimulationVisualizer.Options(false, false, color));
        }
        if ("verbose".equalsIgnoreCase(visualProp)) {
            return Optional.of(new SimulationVisualizer.Options(true, true, color));
        }
        if (visualProp.equalsIgnoreCase(scenarioName)) {
            return Optional.of(new SimulationVisualizer.Options(true, false, color));
        }
        return Optional.empty();
    }

    private static void printRunSummary(String runLabel, ScenarioRunner.Result result) {
        int entries = 0;
        long lastMs = 0L;
        for (RunContext.Logged logged : result.trace()) {
            if (!logged.entry().isReceivedCopy()) {
                entries++;
            }
            lastMs = ScenarioRunner.toBridgeMs(logged.elapsedNanos(), SPEED);
        }
        System.out.printf(
                Locale.ROOT,
                "[BridgeTest] %-34s %3d log entries, last event at %6.2f s%n",
                runLabel,
                entries,
                lastMs / 1000.0);
    }

    private static void runScenarioCheck() throws IOException, InterruptedException {
        String python = Optional.ofNullable(System.getenv("PYTHON"))
                .filter(value -> !value.isBlank())
                .orElse("python3");
        ProcessBuilder pb = new ProcessBuilder(
                python,
                "-I",
                SCENARIOCHECK.toString(),
                SCENARIOS_DIR.toString(),
                ACTUALS_DIR.toString());
        pb.redirectErrorStream(true);
        Process process = pb.start();
        String output;
        try (var in = process.getInputStream()) {
            output = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        int exitCode = process.waitFor();
        System.out.print(output);
        assertEquals(0, exitCode, "scenariocheck failed (exit " + exitCode + "):\n" + output);
    }

    private static boolean hasAlternatives(Path expectedFile) throws IOException {
        for (String raw : Files.readAllLines(expectedFile, StandardCharsets.UTF_8)) {
            int comment = raw.indexOf('#');
            String line = (comment >= 0 ? raw.substring(0, comment) : raw).trim();
            if ("or".equals(line)) {
                return true;
            }
        }
        return false;
    }

    private static void resetDir(Path dir) throws IOException {
        if (Files.exists(dir)) {
            try (Stream<Path> walk = Files.walk(dir)) {
                List<Path> paths = walk.sorted(Comparator.reverseOrder()).toList();
                for (Path p : paths) {
                    Files.delete(p);
                }
            }
        }
        Files.createDirectories(dir);
    }
}
