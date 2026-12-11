package liftbridge;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Consumer;
import java.util.stream.Stream;

/**
 * Interactive console runner that plays one or more lift bridge scenarios on the
 * real controller and fake hardware threads while printing live step narration
 * and an ASCII lift bridge diagram.
 *
 * <p>Run from {@code java/} after {@code mvn test-compile}:
 * <pre>{@code
 * java -cp target/test-classes:target/classes liftbridge.BridgeConsole s1_main
 * java -cp target/test-classes:target/classes liftbridge.BridgeConsole s5_car_stays --speed 5
 * }</pre>
 *
 * <p>Implements: D4, D8, D9
 */
public final class BridgeConsole {
    static final long DEFAULT_SPEED = 10L;
    private static final String DEFAULT_SCENARIO = "s1_main";
    private static final String EXPECTED_SUFFIX = ".expected.txt";

    record Config(
            List<String> targets,
            boolean runAll,
            boolean listOnly,
            boolean showHelp,
            long speed,
            SimulationVisualizer.Options visualOptions) {
        Config {
            targets = List.copyOf(targets);
            Objects.requireNonNull(visualOptions, "visualOptions");
        }
    }

    private BridgeConsole() {}

    public static void main(String[] args) throws IOException {
        boolean defaultColor = System.console() != null && System.getenv("NO_COLOR") == null;
        Config config;
        try {
            config = parseArgs(args, defaultColor);
        } catch (IllegalArgumentException e) {
            System.err.println("Invalid arguments: " + e.getMessage());
            printUsage(System.err::println);
            return;
        }

        if (config.showHelp()) {
            printUsage(System.out::println);
            return;
        }

        Path scenariosDir = findScenariosDir();
        if (config.listOnly()) {
            listScenarios(scenariosDir, System.out::println);
            return;
        }

        List<Path> scenarioFiles = resolveTargets(config, scenariosDir);
        if (scenarioFiles.isEmpty()) {
            System.err.println("No scenario files found.");
            return;
        }

        for (int i = 0; i < scenarioFiles.size(); i++) {
            Path file = scenarioFiles.get(i);
            if (i > 0) {
                System.out.println();
            }
            runVisual(file, config.speed(), config.visualOptions(), System.out::println);
        }
    }

    static Config parseArgs(String[] args, boolean defaultColor) {
        Objects.requireNonNull(args, "args");
        List<String> targets = new ArrayList<>();
        boolean runAll = false;
        boolean listOnly = false;
        boolean showHelp = false;
        boolean showDiagram = true;
        boolean verbose = false;
        boolean color = defaultColor;
        long speed = DEFAULT_SPEED;

        for (int i = 0; i < args.length; i++) {
            String arg = args[i];
            switch (arg) {
                case "-h", "--help" -> showHelp = true;
                case "--list" -> listOnly = true;
                case "--all" -> runAll = true;
                case "--steps-only" -> showDiagram = false;
                case "--verbose", "-v" -> verbose = true;
                case "--color" -> color = true;
                case "--no-color" -> color = false;
                case "--speed", "-s" -> {
                    if (i + 1 >= args.length) {
                        throw new IllegalArgumentException("--speed requires an integer value");
                    }
                    speed = parseSpeed(args[++i]);
                }
                default -> {
                    if (arg.startsWith("--speed=")) {
                        speed = parseSpeed(arg.substring("--speed=".length()));
                    } else if (arg.startsWith("-")) {
                        throw new IllegalArgumentException("Unknown option: " + arg);
                    } else {
                        targets.add(arg);
                    }
                }
            }
        }

        // Validate speed early using Timing's exact rule (positive divisor of 1000).
        validateSpeed(speed);

        return new Config(
                targets,
                runAll,
                listOnly,
                showHelp,
                speed,
                new SimulationVisualizer.Options(showDiagram, verbose, color));
    }

    static ScenarioRunner.Result runVisual(
            Path scenarioFile,
            long speed,
            SimulationVisualizer.Options options,
            Consumer<String> out) throws IOException {
        Objects.requireNonNull(scenarioFile, "scenarioFile");
        Objects.requireNonNull(options, "options");
        Objects.requireNonNull(out, "out");

        String name = scenarioDisplayName(scenarioFile);
        Scenario scenario = Scenario.parse(scenarioFile);
        SimulationVisualizer visualizer = new SimulationVisualizer(out, options);
        visualizer.printHeader(name, scenario, speed);
        ScenarioRunner.Result result = ScenarioRunner.run(scenario, speed, visualizer);
        visualizer.printFooter(name, result, speed);
        return result;
    }

    static String scenarioDisplayName(Path path) {
        String fileName = Scenario.fileName(path);
        return fileName.endsWith(".txt")
                ? fileName.substring(0, fileName.length() - 4)
                : fileName;
    }

    private static long parseSpeed(String raw) {
        try {
            long value = Long.parseLong(raw);
            validateSpeed(value);
            return value;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Speed must be a positive integer dividing 1000: " + raw, e);
        }
    }

    private static void validateSpeed(long speed) {
        if (speed <= 0L || 1_000L % speed != 0L) {
            throw new IllegalArgumentException("Speed must be a positive integer dividing 1000: " + speed);
        }
    }

    private static Path findScenariosDir() {
        Path parent = Path.of("..", "scenarios");
        if (Files.isDirectory(parent)) {
            return parent;
        }
        return Path.of("scenarios");
    }

    private static List<Path> resolveTargets(Config config, Path scenariosDir) throws IOException {
        if (config.runAll()) {
            return findAllScenarios(scenariosDir);
        }
        List<String> requested = config.targets().isEmpty()
                ? List.of(DEFAULT_SCENARIO)
                : config.targets();
        List<Path> resolved = new ArrayList<>();
        for (String target : requested) {
            Optional<Path> path = resolveScenarioPath(target, scenariosDir);
            if (path.isEmpty()) {
                throw new IllegalArgumentException(
                        "Scenario not found: '" + target + "' (checked directly and in " + scenariosDir + ")");
            }
            resolved.add(path.get());
        }
        return resolved;
    }

    static Optional<Path> resolveScenarioPath(String target, Path scenariosDir) {
        Objects.requireNonNull(target, "target");
        Objects.requireNonNull(scenariosDir, "scenariosDir");
        Path direct = Path.of(target);
        if (Files.isRegularFile(direct)) {
            return Optional.of(direct);
        }
        Path inDir = scenariosDir.resolve(target);
        if (Files.isRegularFile(inDir)) {
            return Optional.of(inDir);
        }
        Path withExt = scenariosDir.resolve(target + ".txt");
        if (Files.isRegularFile(withExt)) {
            return Optional.of(withExt);
        }
        return Optional.empty();
    }

    private static List<Path> findAllScenarios(Path scenariosDir) throws IOException {
        if (!Files.isDirectory(scenariosDir)) {
            return List.of();
        }
        try (Stream<Path> stream = Files.list(scenariosDir)) {
            return stream
                    .filter(p -> {
                        String name = Scenario.fileName(p);
                        return name.endsWith(".txt") && !name.endsWith(EXPECTED_SUFFIX);
                    })
                    .sorted()
                    .toList();
        }
    }

    private static void listScenarios(Path scenariosDir, Consumer<String> out) throws IOException {
        List<Path> files = findAllScenarios(scenariosDir);
        out.accept("Available scenarios in " + scenariosDir + " (" + files.size() + "):");
        for (Path file : files) {
            out.accept("  " + scenarioDisplayName(file));
        }
    }

    private static void printUsage(Consumer<String> out) {
        out.accept("Usage: java -cp target/test-classes:target/classes liftbridge.BridgeConsole [options] [scenario...]");
        out.accept("");
        out.accept("Options:");
        out.accept("  --speed <N>, -s <N>  Simulation speed divisor of 1000 (default: "
                + DEFAULT_SPEED + "; 1 = real time, 20 = fast)");
        out.accept("  --steps-only         Print timestamped steps without the ASCII lift bridge diagram");
        out.accept("  --verbose, -v        Also print timer commands and received inter-controller copies");
        out.accept("  --color              Force ANSI colors");
        out.accept("  --no-color           Disable ANSI colors");
        out.accept("  --all                Run all scenarios in ../scenarios");
        out.accept("  --list               List available scenarios");
        out.accept("  --help, -h           Show this help message");
        out.accept("");
        out.accept(String.format(
                Locale.ROOT,
                "Examples:%n  BridgeConsole s1_main%n  BridgeConsole s5_car_stays --speed 5%n"
                        + "  BridgeConsole ../scenarios/s12_barriers_stuck_down.txt --verbose"));
    }
}
