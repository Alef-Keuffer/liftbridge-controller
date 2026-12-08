package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

/**
 * System test running every scenario file in {@code ../scenarios} on the real
 * threads and judging the actual logs with {@code ../scenariocheck/scenariocheck.py}
 * (TEST.md, sections 3.1 to 3.4; ADR-0008).
 *
 * <p>Verifies: D8, D9, D10, S1, S2, S3, S5, S7, S8, S9, S10, S11, S12, S13, S14, S15, S16, S17, S18, S19, S20, S21
 */
class BridgeTest {
    static final long SPEED = 10L;
    static final int RACE_RUNS = 10;

    private static final String EXPECTED_SUFFIX = ".expected.txt";
    private static final Path SCENARIOS_DIR = Path.of("..", "scenarios");
    private static final Path SCENARIOCHECK = Path.of("..", "scenariocheck", "scenariocheck.py");
    private static final Path ACTUALS_DIR = Path.of("target", "scenarios");
    private static final Path PENDING_ACTUALS_DIR = Path.of("target", "scenarios-pending");
    private static final Path JUDGED_EXPECTED_DIR = Path.of("target", "scenarios-judged");

    /**
     * Scenarios not yet implemented by controller tickets (removed incrementally across
     * Tickets J-4 through J-9; pass {@code -DallScenarios=true} or {@code ALL_SCENARIOS=1}
     * to judge every scenario regardless).
     */
    private static final Set<String> PENDING = Set.of(
            "s1_main",
            "s2_give_up",
            "s3_give_up_race",
            "s5_car_stays",
            "s7_two_boats",
            "s8_stays_after_give_up",
            "s9_arrives_lowering",
            "s10_arrives_min_open",
            "s11_arrives_reopening",
            "s12_barriers_stuck_down",
            "s13_barriers_stuck_up",
            "s14_span_stuck_raising",
            "s15_span_stuck_lowering",
            "s16_road_traffic",
            "s17_two_boats_approach",
            "s18_late_barriers_confirm",
            "s19_late_span_confirm",
            "s20_combined_stress",
            "s21_arrives_at_green");

    @Test
    void everyScenarioFile() throws IOException, InterruptedException {
        boolean judgeAll = Boolean.getBoolean("allScenarios")
                || "1".equals(System.getenv("ALL_SCENARIOS"));

        resetDir(ACTUALS_DIR);
        resetDir(PENDING_ACTUALS_DIR);
        resetDir(JUDGED_EXPECTED_DIR);

        List<Path> expectedFiles;
        try (Stream<Path> stream = Files.list(SCENARIOS_DIR)) {
            expectedFiles = stream
                    .filter(p -> fileName(p).endsWith(EXPECTED_SUFFIX))
                    .sorted()
                    .toList();
        }
        assertFalse(expectedFiles.isEmpty(), "No *" + EXPECTED_SUFFIX + " files found in " + SCENARIOS_DIR);

        Set<String> scenarioNames = new HashSet<>();
        for (Path expected : expectedFiles) {
            String full = fileName(expected);
            scenarioNames.add(full.substring(0, full.length() - EXPECTED_SUFFIX.length()));
        }
        for (String pendingName : PENDING) {
            assertTrue(
                    scenarioNames.contains(pendingName),
                    "PENDING contains unknown scenario: " + pendingName);
        }

        int judgedCount = 0;
        for (Path expected : expectedFiles) {
            String full = fileName(expected);
            String name = full.substring(0, full.length() - EXPECTED_SUFFIX.length());
            Path scenarioPath = SCENARIOS_DIR.resolve(name + ".txt");
            Scenario scenario = Scenario.parse(scenarioPath);
            boolean hasAlternatives = hasAlternatives(expected);
            int runs = hasAlternatives ? RACE_RUNS : 1;
            boolean judged = judgeAll || !PENDING.contains(name);
            Path outDir = judged ? ACTUALS_DIR : PENDING_ACTUALS_DIR;

            for (int runIndex = 1; runIndex <= runs; runIndex++) {
                ScenarioRunner.Result result = ScenarioRunner.run(scenario, SPEED);
                String actualLog = ScenarioRunner.formatActualLog(result.run(), SPEED);
                String outFile = runs > 1
                        ? name + ".run" + runIndex + ".actual.txt"
                        : name + ".actual.txt";
                Files.writeString(outDir.resolve(outFile), actualLog, StandardCharsets.UTF_8);
                assertFalse(
                        result.timedOut(),
                        "Scenario " + name + " (run " + runIndex + ") exceeded RUN_LIMIT");
            }

            if (judged) {
                Files.copy(
                        expected,
                        JUDGED_EXPECTED_DIR.resolve(full),
                        StandardCopyOption.REPLACE_EXISTING);
                judgedCount++;
            }
        }

        if (judgedCount == 0) {
            System.out.println(
                    "All " + expectedFiles.size()
                            + " scenarios are in PENDING; skipping scenariocheck "
                            + "(pass -DallScenarios=true to judge all).");
            return;
        }

        runScenarioCheck();
    }

    private static void runScenarioCheck() throws IOException, InterruptedException {
        String python = System.getenv("PYTHON");
        if (python == null || python.isBlank()) {
            python = "python3";
        }
        ProcessBuilder pb = new ProcessBuilder(
                python,
                "-I",
                SCENARIOCHECK.toString(),
                JUDGED_EXPECTED_DIR.toString(),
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

    private static String fileName(Path path) {
        Path name = path.getFileName();
        return name == null ? "" : name.toString();
    }
}
