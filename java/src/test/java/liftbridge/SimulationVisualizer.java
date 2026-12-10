package liftbridge;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.function.Consumer;

import liftbridge.Messages.Barriers;
import liftbridge.Messages.Entry;
import liftbridge.Messages.Light;
import liftbridge.Messages.Motion;
import liftbridge.Messages.RiverIn;
import liftbridge.Messages.RiverOut;
import liftbridge.Messages.RiverReply;
import liftbridge.Messages.RoadIn;
import liftbridge.Messages.RoadOut;
import liftbridge.Messages.RoadReply;
import liftbridge.Messages.Side;
import liftbridge.Messages.SpanIn;
import liftbridge.Messages.SpanOut;
import liftbridge.SpanHardware.SpanPosition;

/**
 * Console visualizer for live lift bridge scenario runs.
 *
 * <p>Prints timestamped step narration for cars, boats, and the three controllers,
 * alongside a side-view ASCII lift bridge diagram whenever the physical state changes.
 * Runs exclusively on the single test-driver thread and shares no state with the
 * controller or hardware threads.
 *
 * <p>Implements: J1, J2, E2, E3, AS1, AS2, AS3, C4, C5, C7, C8, D3, D6, D8, D14, D21
 */
final class SimulationVisualizer implements ScenarioRunner.Observer {
    /** Display options for {@link SimulationVisualizer}. */
    record Options(boolean showDiagram, boolean verbose, boolean color) {
        static final Options DEFAULT = new Options(true, false, false);
    }

    private enum BarrierPosition {
        UP("UP"),
        GOING_DOWN("GOING DOWN"),
        DOWN("DOWN"),
        GOING_UP("GOING UP");

        private final String label;

        BarrierPosition(String label) {
            this.label = label;
        }

        String label() {
            return label;
        }
    }

    private enum Holder {
        ROAD("Road"),
        RIVER("River"),
        NONE("None");

        private final String label;

        Holder(String label) {
            this.label = label;
        }

        String label() {
            return label;
        }
    }

    private static final int LEFT_WIDTH = 7;
    private static final int SPAN_WIDTH = 21;
    private static final int RIGHT_WIDTH = 21;
    private static final int INNER_WIDTH = LEFT_WIDTH + 1 + SPAN_WIDTH + 1 + RIGHT_WIDTH;

    private static final String ANSI_RESET = "\u001B[0m";
    private static final String ANSI_BOLD = "\u001B[1m";
    private static final String ANSI_DIM = "\u001B[2m";
    private static final String ANSI_RED = "\u001B[31m";
    private static final String ANSI_GREEN = "\u001B[32m";
    private static final String ANSI_YELLOW = "\u001B[33m";
    private static final String ANSI_BLUE = "\u001B[34m";
    private static final String ANSI_MAGENTA = "\u001B[35m";
    private static final String ANSI_CYAN = "\u001B[36m";

    private final Consumer<String> out;
    private final Options options;

    // Physical visual state tracked on the test-driver thread (initial rest state: SPEC.md, AS3).
    private Light roadLight = Light.Green;
    private BarrierPosition barriers = BarrierPosition.UP;
    private SpanPosition spanPosition = SpanPosition.Down;
    private Holder holder = Holder.ROAD;
    private Light boatSignal = Light.Red;
    private boolean roadAlarm;
    private boolean spanAlarm;
    private final List<Integer> carsWaiting = new ArrayList<>();
    private final List<Integer> carsOnSpan = new ArrayList<>();
    private final List<Integer> boatsAtApproach = new ArrayList<>();
    private final List<Integer> boatsInChannel = new ArrayList<>();
    private String lastDiagramKey = "";

    SimulationVisualizer(Consumer<String> out, Options options) {
        this.out = Objects.requireNonNull(out, "out");
        this.options = Objects.requireNonNull(options, "options");
    }

    /** Prints the scenario banner and initial rest-state diagram. */
    void printHeader(String scenarioName, Scenario scenario, long speed) {
        Objects.requireNonNull(scenarioName, "scenarioName");
        Objects.requireNonNull(scenario, "scenario");
        String title = "=== Lift Bridge Simulation: " + scenarioName + " (speed " + speed + "x) ===";
        out.accept(style(ANSI_BOLD + ANSI_CYAN, title));
        out.accept(String.format(
                Locale.ROOT,
                "Cars: %d (cross %s) | Boats: %d (enter %s, pass %s) | Barriers: %s | Span: %s | Stuck: %s",
                scenario.cars().size(),
                formatSeconds(scenario.carCrossMs()),
                scenario.boats().size(),
                formatSeconds(scenario.boatEnterMs()),
                formatSeconds(scenario.boatPassMs()),
                formatSeconds(scenario.barrierTravelMs()),
                formatSeconds(scenario.spanTravelMs()),
                formatStuck(scenario.stuck())));
        emitDiagramIfChanged(0L);
    }

    /** Prints the completion summary for a finished scenario run. */
    void printFooter(String scenarioName, ScenarioRunner.Result result, long speed) {
        Objects.requireNonNull(scenarioName, "scenarioName");
        Objects.requireNonNull(result, "result");
        int loggedEvents = 0;
        long lastMs = 0L;
        for (RunContext.Logged logged : result.trace()) {
            if (!logged.entry().isReceivedCopy()) {
                loggedEvents++;
            }
            lastMs = ScenarioRunner.toBridgeMs(logged.elapsedNanos(), speed);
        }
        String status = result.timedOut() ? "TIMED OUT (RUN_LIMIT)" : "FINISHED";
        String colorCode = result.timedOut() ? ANSI_BOLD + ANSI_RED : ANSI_BOLD + ANSI_GREEN;
        out.accept(style(
                colorCode,
                String.format(
                        Locale.ROOT,
                        "=== %s: %s (%d log entries, last event at %s) ===",
                        scenarioName,
                        status,
                        loggedEvents,
                        formatSeconds(lastMs))));
    }

    @Override
    public void onTraceEntry(long bridgeMs, Entry scaledEntry) {
        if (scaledEntry.isReceivedCopy()) {
            if (options.verbose()) {
                printStep(bridgeMs, tagFor(scaledEntry), describeReceivedCopy(scaledEntry), scaledEntry.format());
            }
            return;
        }

        String description = applyAndDescribe(scaledEntry);
        boolean isTimer = isTimerCommand(scaledEntry);
        if (!isTimer || options.verbose()) {
            printStep(bridgeMs, tagFor(scaledEntry), description, scaledEntry.format());
        }
        emitDiagramIfChanged(bridgeMs);
    }

    @Override
    public void onCarArrive(long bridgeMs, int carId, boolean enterSent) {
        if (enterSent) {
            printStep(bridgeMs, "CAR", "Car " + carId + " reaches road light (green) -> tries to enter", "");
        } else {
            addUnique(carsWaiting, carId);
            printStep(bridgeMs, "CAR", "Car " + carId + " waits at red road light", "");
            emitDiagramIfChanged(bridgeMs);
        }
    }

    @Override
    public void onWaitingCarEnter(long bridgeMs, int carId) {
        carsWaiting.remove(Integer.valueOf(carId));
        printStep(bridgeMs, "CAR", "Car " + carId + " sees green road light -> tries to enter", "");
    }

    @Override
    public void onCarReply(long bridgeMs, int carId, RoadReply reply) {
        switch (reply) {
            case Entered -> {
                carsWaiting.remove(Integer.valueOf(carId));
                addUnique(carsOnSpan, carId);
                printStep(bridgeMs, "CAR", "Car " + carId + " enters the span", "");
                emitDiagramIfChanged(bridgeMs);
            }
            case Stopped -> {
                addUnique(carsWaiting, carId);
                printStep(bridgeMs, "CAR", "Car " + carId + " stopped by red road light", "");
                emitDiagramIfChanged(bridgeMs);
            }
            case Green, Red -> {
                // Light replies are routed through onRoadLightReply.
            }
        }
    }

    @Override
    public void onCarLeave(long bridgeMs, int carId) {
        carsOnSpan.remove(Integer.valueOf(carId));
        printStep(bridgeMs, "CAR", "Car " + carId + " drives off the span", "");
        emitDiagramIfChanged(bridgeMs);
    }

    @Override
    public void onBoatArrive(long bridgeMs, int boatId) {
        addUnique(boatsAtApproach, boatId);
        printStep(bridgeMs, "BOAT", "Boat " + boatId + " arrives at the approach", "");
        emitDiagramIfChanged(bridgeMs);
    }

    @Override
    public void onBoatPassSent(long bridgeMs, int boatId) {
        if (options.verbose()) {
            printStep(bridgeMs, "BOAT", "Boat " + boatId + " tries to pass the boat signal", "");
        }
    }

    @Override
    public void onBoatReply(long bridgeMs, int boatId, RiverReply reply) {
        switch (reply) {
            case Passed -> {
                boatsAtApproach.remove(Integer.valueOf(boatId));
                addUnique(boatsInChannel, boatId);
                printStep(bridgeMs, "BOAT", "Boat " + boatId + " passes boat signal into the channel", "");
                emitDiagramIfChanged(bridgeMs);
            }
            case Stopped -> {
                printStep(bridgeMs, "BOAT", "Boat " + boatId + " stopped by red boat signal (stays at approach)", "");
                emitDiagramIfChanged(bridgeMs);
            }
            case Green, Red -> {
                // Signal replies are routed through onBoatSignalReply.
            }
        }
    }

    @Override
    public void onBoatTurnBack(long bridgeMs, int boatId) {
        boatsAtApproach.remove(Integer.valueOf(boatId));
        printStep(bridgeMs, "BOAT", "Boat " + boatId + " turns back from the approach", "");
        emitDiagramIfChanged(bridgeMs);
    }

    @Override
    public void onBoatLeave(long bridgeMs, int boatId) {
        boatsInChannel.remove(Integer.valueOf(boatId));
        printStep(bridgeMs, "BOAT", "Boat " + boatId + " leaves the channel", "");
        emitDiagramIfChanged(bridgeMs);
    }

    @Override
    public void onRoadLightReply(long bridgeMs, Light light) {
        if (options.verbose()) {
            printStep(bridgeMs, "CAR", "Cars see road light " + light, "");
        }
    }

    @Override
    public void onBoatSignalReply(long bridgeMs, Light signal) {
        if (options.verbose()) {
            printStep(bridgeMs, "BOAT", "Boats see boat signal " + signal, "");
        }
    }

    /** Renders the current 6-line ASCII lift bridge snapshot (plain text, exact alignment). */
    List<String> renderDiagram(long bridgeMs) {
        String topCenter = switch (spanPosition) {
            case Raised -> repeat('=', SPAN_WIDTH);
            case Rising -> center("   ^   ^   ^   ", SPAN_WIDTH, ' ');
            case Lowering -> center("   v   v   v   ", SPAN_WIDTH, ' ');
            case Down -> repeat(' ', SPAN_WIDTH);
        };

        String roadLightBadge = roadLight == Light.Green ? "(G)" : "(R)";
        char barrierGlyph = barrierGlyph();
        String midLeft = " " + roadLightBadge + " " + barrierGlyph + " ";

        String midCenter = switch (spanPosition) {
            case Rising -> spanAlarm
                    ? center("[!! STUCK !!]", SPAN_WIDTH, '=')
                    : center("[  RISING   ]", SPAN_WIDTH, '=');
            case Lowering -> spanAlarm
                    ? center("[!! STUCK !!]", SPAN_WIDTH, '=')
                    : center("[ LOWERING  ]", SPAN_WIDTH, '=');
            case Down, Raised -> repeat(' ', SPAN_WIDTH);
        };

        String midRight = alarmBanner();

        String roadLeft = formatWaitingCars();
        String roadCenter = spanPosition == SpanPosition.Down
                ? formatSpanCars()
                : repeat(' ', SPAN_WIDTH);
        String roadRight = padRight("=======", RIGHT_WIDTH, ' ');

        String canalLeft = repeat('~', LEFT_WIDTH);
        String canalCenter = formatChannelBoats();
        String boatSignalBadge = boatSignal == Light.Green ? "(G)" : "(R)";
        String canalRight = formatApproachBoats(boatSignalBadge);

        String border = "  +" + repeat('-', INNER_WIDTH) + "+";
        String row1 = "  |" + repeat(' ', LEFT_WIDTH) + "|" + topCenter + "|" + repeat(' ', RIGHT_WIDTH) + "|";
        String row2 = "  |" + midLeft + "|" + midCenter + "|" + midRight + "|";
        String row3 = "  |" + roadLeft + "|" + roadCenter + "|" + roadRight + "|";
        String row4 = "  |" + canalLeft + "|" + canalCenter + "|" + canalRight + "|";

        String alarmSuffix = formatAlarmSuffix();
        List<String> lines = List.of(
                border + "  t = " + formatSeconds(bridgeMs),
                row1 + "  Road light   : " + roadLightLabel(),
                row2 + "  Barriers     : " + barriers.label() + (roadAlarm ? " (FAULT)" : ""),
                row3 + "  Span position: " + spanPositionLabel() + "  (Holder: " + holder.label() + ")",
                row4 + "  Boat signal  : " + boatSignalLabel(),
                border + "  Traffic      : wait=" + carsWaiting.size()
                        + " span=" + carsOnSpan.size()
                        + " | approach=" + boatsAtApproach.size()
                        + " channel=" + boatsInChannel.size()
                        + alarmSuffix);

        if (!options.color()) {
            return lines;
        }
        List<String> colored = new ArrayList<>(lines.size());
        for (String line : lines) {
            colored.add(colorizeDiagramLine(line));
        }
        return colored;
    }

    private void emitDiagramIfChanged(long bridgeMs) {
        if (!options.showDiagram()) {
            return;
        }
        String key = stateKey();
        if (key.equals(lastDiagramKey)) {
            return;
        }
        lastDiagramKey = key;
        for (String line : renderDiagram(bridgeMs)) {
            out.accept(line);
        }
    }

    private String stateKey() {
        return roadLight + "|" + barriers + "|" + spanPosition + "|" + holder + "|" + boatSignal
                + "|" + roadAlarm + "|" + spanAlarm
                + "|" + carsWaiting + "|" + carsOnSpan
                + "|" + boatsAtApproach + "|" + boatsInChannel;
    }

    private String applyAndDescribe(Entry entry) {
        return switch (entry) {
            case Entry.RoadInput roadIn -> applyRoadInput(roadIn.input());
            case Entry.RoadOutput roadOut -> applyRoadOutput(roadOut.output());
            case Entry.RiverInput riverIn -> applyRiverInput(riverIn.input());
            case Entry.RiverOutput riverOut -> applyRiverOutput(riverOut.output());
            case Entry.SpanInput spanIn -> applySpanInput(spanIn.input());
            case Entry.SpanOutput spanOut -> applySpanOutput(spanOut.output());
        };
    }

    private String applyRoadInput(RoadIn input) {
        return switch (input) {
            case SpanOccupied -> "Span sensor: occupied";
            case SpanClear -> "Span sensor: clear";
            case BarriersDown -> {
                barriers = BarrierPosition.DOWN;
                yield "Barriers confirmed DOWN";
            }
            case BarriersUp -> {
                barriers = BarrierPosition.UP;
                yield "Barriers confirmed UP";
            }
            case Revoke -> "Received Revoke from span controller";
            case Granted -> "Received Granted from span controller";
            case Timeout -> "Road timer expired";
        };
    }

    private String applyRoadOutput(RoadOut output) {
        return switch (output) {
            case RoadOut.Light cmd -> {
                roadLight = cmd.light();
                yield "Road light -> " + cmd.light().name().toUpperCase(Locale.ROOT);
            }
            case RoadOut.Barriers cmd -> {
                barriers = cmd.barriers() == Barriers.Down
                        ? BarrierPosition.GOING_DOWN
                        : BarrierPosition.GOING_UP;
                yield cmd.barriers() == Barriers.Down
                        ? "Barriers -> going down..."
                        : "Barriers -> going up...";
            }
            case RoadOut.Alarm alarm -> {
                roadAlarm = true;
                yield "ALARM! Road controller entered fault";
            }
            case RoadOut.Release release -> {
                holder = Holder.NONE;
                yield "Releases span to span controller";
            }
            case RoadOut.StartTimer timer -> "Starts timer (" + formatSeconds(timer.ms()) + ")";
            case RoadOut.StopTimer stopTimer -> "Stops timer";
        };
    }

    private static String applyRiverInput(RiverIn input) {
        return switch (input) {
            case ApproachOccupied -> "Approach sensor: occupied";
            case ApproachClear -> "Approach sensor: clear";
            case ChannelOccupied -> "Channel sensor: occupied";
            case ChannelClear -> "Channel sensor: clear";
            case SignalRed -> "Boat signal confirmed RED";
            case Granted -> "Received Granted from span controller";
            case Timeout -> "Give-up timer expired";
        };
    }

    private String applyRiverOutput(RiverOut output) {
        return switch (output) {
            case RiverOut.Signal cmd -> {
                boatSignal = cmd.light();
                yield "Boat signal -> " + cmd.light().name().toUpperCase(Locale.ROOT);
            }
            case RiverOut.Request request -> "Requests span from span controller";
            case RiverOut.Release release -> {
                holder = Holder.NONE;
                yield "Releases span to span controller";
            }
            case RiverOut.StartTimer timer -> "Starts timer (" + formatSeconds(timer.ms()) + ")";
            case RiverOut.StopTimer stopTimer -> "Stops timer";
        };
    }

    private String applySpanInput(SpanIn input) {
        return switch (input) {
            case SpanIn.Request request -> "Received Request from river controller";
            case SpanIn.Release rel -> "Received Release(" + rel.side() + ")";
            case SpanIn.Raised raised -> {
                spanPosition = SpanPosition.Raised;
                yield "Span confirmed RAISED";
            }
            case SpanIn.Down down -> {
                spanPosition = SpanPosition.Down;
                yield "Span confirmed DOWN";
            }
            case SpanIn.Timeout timeout -> "Span timer expired";
        };
    }

    private String applySpanOutput(SpanOut output) {
        return switch (output) {
            case SpanOut.Motor motor -> {
                spanPosition = motor.motion() == Motion.Raise
                        ? SpanPosition.Rising
                        : SpanPosition.Lowering;
                yield motor.motion() == Motion.Raise
                        ? "Span motor -> RISING..."
                        : "Span motor -> LOWERING...";
            }
            case SpanOut.Alarm alarm -> {
                spanAlarm = true;
                yield "ALARM! Span controller entered fault";
            }
            case SpanOut.Revoke revoke -> "Revokes span from road controller";
            case SpanOut.Granted granted -> {
                holder = granted.side() == Side.Road ? Holder.ROAD : Holder.RIVER;
                yield "Grants span to " + granted.side().name().toLowerCase(Locale.ROOT) + " controller";
            }
            case SpanOut.StartTimer timer -> "Starts timer (" + formatSeconds(timer.ms()) + ")";
            case SpanOut.StopTimer stopTimer -> "Stops timer";
        };
    }

    private static String describeReceivedCopy(Entry entry) {
        return switch (entry) {
            case Entry.RoadInput roadIn -> "Received " + roadIn.input() + " from span controller";
            case Entry.RiverInput riverIn -> "Received " + riverIn.input() + " from span controller";
            case Entry.SpanInput spanIn -> "Received " + spanIn.input();
            case Entry.RoadOutput roadOut -> roadOut.output().toString();
            case Entry.RiverOutput riverOut -> riverOut.output().toString();
            case Entry.SpanOutput spanOut -> spanOut.output().toString();
        };
    }

    private void printStep(long bridgeMs, String tag, String description, String rawMessage) {
        String timeStr = String.format(Locale.ROOT, "[%6.2f s]", bridgeMs / 1000.0);
        String paddedTag = String.format(Locale.ROOT, "%-5s", tag);
        String renderedTag = style(tagColor(tag), paddedTag);
        if (rawMessage.isEmpty()) {
            out.accept(timeStr + " " + renderedTag + " " + description);
        } else {
            String paddedDesc = String.format(Locale.ROOT, "%-42s", description);
            out.accept(timeStr + " " + renderedTag + " " + paddedDesc + " " + style(ANSI_DIM, "(" + rawMessage + ")"));
        }
    }

    private String tagColor(String tag) {
        return switch (tag) {
            case "CAR" -> ANSI_CYAN;
            case "BOAT" -> ANSI_BLUE;
            case "ROAD" -> ANSI_YELLOW;
            case "RIVER" -> ANSI_BLUE + ANSI_BOLD;
            case "SPAN" -> ANSI_MAGENTA;
            default -> "";
        };
    }

    private static String tagFor(Entry entry) {
        return switch (entry) {
            case Entry.RoadInput ignored -> "ROAD";
            case Entry.RoadOutput ignored -> "ROAD";
            case Entry.RiverInput ignored -> "RIVER";
            case Entry.RiverOutput ignored -> "RIVER";
            case Entry.SpanInput ignored -> "SPAN";
            case Entry.SpanOutput ignored -> "SPAN";
        };
    }

    private static boolean isTimerCommand(Entry entry) {
        return switch (entry) {
            case Entry.RoadOutput roadOut ->
                    roadOut.output() instanceof RoadOut.StartTimer
                            || roadOut.output() instanceof RoadOut.StopTimer;
            case Entry.RiverOutput riverOut ->
                    riverOut.output() instanceof RiverOut.StartTimer
                            || riverOut.output() instanceof RiverOut.StopTimer;
            case Entry.SpanOutput spanOut ->
                    spanOut.output() instanceof SpanOut.StartTimer
                            || spanOut.output() instanceof SpanOut.StopTimer;
            case Entry.RoadInput ignored -> false;
            case Entry.RiverInput ignored -> false;
            case Entry.SpanInput ignored -> false;
        };
    }

    private char barrierGlyph() {
        if (roadAlarm) {
            return '!';
        }
        return switch (barriers) {
            case UP -> '/';
            case GOING_DOWN, GOING_UP -> '\\';
            case DOWN -> '_';
        };
    }

    private String alarmBanner() {
        if (roadAlarm && spanAlarm) {
            return center("!! ROAD+SPAN ALARM !!", RIGHT_WIDTH, ' ');
        }
        if (roadAlarm) {
            return center("!! ROAD ALARM !!", RIGHT_WIDTH, ' ');
        }
        if (spanAlarm) {
            return center("!! SPAN ALARM !!", RIGHT_WIDTH, ' ');
        }
        return repeat(' ', RIGHT_WIDTH);
    }

    private String formatAlarmSuffix() {
        if (roadAlarm && spanAlarm) {
            return " | ALARM: ROAD + SPAN";
        }
        if (roadAlarm) {
            return " | ALARM: ROAD";
        }
        if (spanAlarm) {
            return " | ALARM: SPAN";
        }
        return "";
    }

    private String formatWaitingCars() {
        if (carsWaiting.isEmpty()) {
            return repeat('=', LEFT_WIDTH);
        }
        String label = carsWaiting.size() == 1
                ? "[C" + carsWaiting.get(0) + "]"
                : "[" + carsWaiting.size() + "C]";
        return center(label, LEFT_WIDTH, '=');
    }

    private String formatSpanCars() {
        if (carsOnSpan.isEmpty()) {
            return repeat('=', SPAN_WIDTH);
        }
        String label = carsOnSpan.size() == 1
                ? "[Car " + carsOnSpan.get(0) + "]"
                : "[" + joinIds("C", carsOnSpan) + "]";
        return center(label, SPAN_WIDTH, '=');
    }

    private String formatChannelBoats() {
        if (boatsInChannel.isEmpty()) {
            return repeat('~', SPAN_WIDTH);
        }
        String label = boatsInChannel.size() == 1
                ? "<Boat " + boatsInChannel.get(0) + ">"
                : "<" + joinIds("B", boatsInChannel) + ">";
        return center(label, SPAN_WIDTH, '~');
    }

    private String formatApproachBoats(String signalBadge) {
        String prefix = "~~~" + signalBadge;
        int remaining = RIGHT_WIDTH - prefix.length();
        if (boatsAtApproach.isEmpty()) {
            return prefix + repeat('~', remaining);
        }
        String label = boatsAtApproach.size() == 1
                ? "<Boat " + boatsAtApproach.get(0) + ">"
                : "<" + joinIds("B", boatsAtApproach) + ">";
        return prefix + padRight("~" + label, remaining, '~');
    }

    private static String joinIds(String prefix, List<Integer> ids) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < ids.size(); i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(prefix).append(ids.get(i));
        }
        return sb.toString();
    }

    private String roadLightLabel() {
        return roadLight == Light.Green ? "GREEN" : "RED";
    }

    private String boatSignalLabel() {
        return boatSignal == Light.Green ? "GREEN" : "RED";
    }

    private String spanPositionLabel() {
        String base = switch (spanPosition) {
            case Down -> "DOWN";
            case Rising -> "RISING";
            case Raised -> "RAISED";
            case Lowering -> "LOWERING";
        };
        return spanAlarm ? base + " (FAULT)" : base;
    }

    private static String formatStuck(Bridge.Stuck stuck) {
        return switch (stuck) {
            case Bridge.Stuck.None ignored -> "none";
            case Bridge.Stuck.Barriers b -> "barriers " + b.movement();
            case Bridge.Stuck.Span s -> "span " + s.movement();
        };
    }

    private static String formatSeconds(long ms) {
        return String.format(Locale.ROOT, "%.2f s", ms / 1000.0);
    }

    private static void addUnique(List<Integer> list, int id) {
        if (!list.contains(id)) {
            list.add(id);
        }
    }

    private static String repeat(char ch, int count) {
        return String.valueOf(ch).repeat(Math.max(0, count));
    }

    private static String center(String text, int width, char padChar) {
        if (text.length() >= width) {
            return text.substring(0, width);
        }
        int totalPad = width - text.length();
        int left = totalPad / 2;
        int right = totalPad - left;
        return repeat(padChar, left) + text + repeat(padChar, right);
    }

    private static String padRight(String text, int width, char padChar) {
        if (text.length() >= width) {
            return text.substring(0, width);
        }
        return text + repeat(padChar, width - text.length());
    }

    private String style(String ansiCode, String text) {
        if (!options.color() || ansiCode.isEmpty()) {
            return text;
        }
        return ansiCode + text + ANSI_RESET;
    }

    private String colorizeDiagramLine(String line) {
        String colored = line
                .replace("(G)", ANSI_BOLD + ANSI_GREEN + "(G)" + ANSI_RESET)
                .replace("(R)", ANSI_BOLD + ANSI_RED + "(R)" + ANSI_RESET)
                .replace("!! ROAD+SPAN ALARM !!", ANSI_BOLD + ANSI_RED + "!! ROAD+SPAN ALARM !!" + ANSI_RESET)
                .replace("!! ROAD ALARM !!", ANSI_BOLD + ANSI_RED + "!! ROAD ALARM !!" + ANSI_RESET)
                .replace("!! SPAN ALARM !!", ANSI_BOLD + ANSI_RED + "!! SPAN ALARM !!" + ANSI_RESET)
                .replace("[!! STUCK !!]", ANSI_BOLD + ANSI_RED + "[!! STUCK !!]" + ANSI_RESET);
        return colored;
    }
}
