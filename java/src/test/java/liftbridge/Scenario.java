package liftbridge;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalLong;

import liftbridge.Bridge.HardwareConfig;
import liftbridge.Bridge.Stuck;

/**
 * Parser and immutable model for scenario files in {@code scenarios/<name>.txt}
 * (TEST.md, sections 3.1 and 3.4).
 *
 * <p>Implements: D4, D9
 */
record Scenario(
        long carCrossMs,
        long boatEnterMs,
        long boatPassMs,
        long barrierTravelMs,
        long spanTravelMs,
        Stuck stuck,
        List<CarEvent> cars,
        List<BoatEvent> boats) {

    /** Default time a car stays on the span, in bridge milliseconds (TEST.md, section 3.4). */
    static final long CAR_CROSS = 5_000L;

    /** Default time a boat takes to pass after green and becoming first waiting (TEST.md, section 3.4). */
    static final long BOAT_ENTER = 5_000L;

    /** Default time a boat stays in the channel, in bridge milliseconds (TEST.md, section 3.4). */
    static final long BOAT_PASS = 10_000L;

    /** Default barrier movement duration, in bridge milliseconds (TEST.md, section 3.4). */
    static final long BARRIER_TRAVEL = RoadHardware.BARRIER_TRAVEL;

    /** Default span movement duration, in bridge milliseconds (TEST.md, section 3.4). */
    static final long SPAN_TRAVEL = SpanHardware.SPAN_TRAVEL;

    /** A car reaching the road light at {@code atMs}, with its scenario-file line order. */
    record CarEvent(int id, long atMs, int order) {
        CarEvent {
            if (id < 1) {
                throw new IllegalArgumentException("car id must be >= 1: " + id);
            }
            if (atMs < 0L) {
                throw new IllegalArgumentException("car arrival time must be non-negative: " + atMs);
            }
            if (order < 0) {
                throw new IllegalArgumentException("order must be non-negative: " + order);
            }
        }
    }

    /** A boat reaching the approach at {@code atMs}, optionally turning back at {@code turnsBackAtMs}. */
    record BoatEvent(int id, long atMs, OptionalLong turnsBackAtMs, int order) {
        BoatEvent {
            if (id < 1) {
                throw new IllegalArgumentException("boat id must be >= 1: " + id);
            }
            if (atMs < 0L) {
                throw new IllegalArgumentException("boat arrival time must be non-negative: " + atMs);
            }
            Objects.requireNonNull(turnsBackAtMs, "turnsBackAtMs");
            if (turnsBackAtMs.isPresent() && turnsBackAtMs.getAsLong() < atMs) {
                throw new IllegalArgumentException(
                        "boat turn-back time " + turnsBackAtMs.getAsLong() + " is before arrival " + atMs);
            }
            if (order < 0) {
                throw new IllegalArgumentException("order must be non-negative: " + order);
            }
        }
    }

    Scenario {
        if (carCrossMs < 0L || boatEnterMs < 0L || boatPassMs < 0L
                || barrierTravelMs < 0L || spanTravelMs < 0L) {
            throw new IllegalArgumentException("All scenario durations must be non-negative");
        }
        Objects.requireNonNull(stuck, "stuck");
        cars = List.copyOf(cars);
        boats = List.copyOf(boats);
    }

    /** Returns the largest timestamp named in the scenario file, or {@code 0} if none. */
    long lastScenarioTimeMs() {
        long max = 0L;
        for (CarEvent car : cars) {
            max = Math.max(max, car.atMs());
        }
        for (BoatEvent boat : boats) {
            max = Math.max(max, boat.atMs());
            if (boat.turnsBackAtMs().isPresent()) {
                max = Math.max(max, boat.turnsBackAtMs().getAsLong());
            }
        }
        return max;
    }

    /** Builds the speed-scaled fake-hardware configuration using integer division (TEST.md, section 3.4). */
    HardwareConfig hardwareConfig(long speed) {
        return new HardwareConfig(barrierTravelMs / speed, spanTravelMs / speed, stuck);
    }

    /** Parses a scenario file from disk using UTF-8. */
    static Scenario parse(Path path) throws IOException {
        Objects.requireNonNull(path, "path");
        return parse(Files.readString(path, StandardCharsets.UTF_8));
    }

    /** Returns the final path component as a string, or {@code ""} if {@code path} has none. */
    static String fileName(Path path) {
        Objects.requireNonNull(path, "path");
        return Optional.ofNullable(path.getFileName()).map(Path::toString).orElse("");
    }

    /** Parses scenario text in the format of TEST.md, section 3.1. */
    static Scenario parse(String text) {
        Objects.requireNonNull(text, "text");
        long carCross = CAR_CROSS;
        long boatEnter = BOAT_ENTER;
        long boatPass = BOAT_PASS;
        long barrierTravel = BARRIER_TRAVEL;
        long spanTravel = SPAN_TRAVEL;
        Stuck stuck = new Stuck.None();
        List<CarEvent> cars = new ArrayList<>();
        List<BoatEvent> boats = new ArrayList<>();

        String[] lines = text.split("\\R", -1);
        int order = 0;
        for (int i = 0; i < lines.length; i++) {
            int lineNo = i + 1;
            String raw = lines[i];
            int comment = raw.indexOf('#');
            String trimmed = (comment >= 0 ? raw.substring(0, comment) : raw).trim();
            if (trimmed.isEmpty()) {
                continue;
            }

            int eq = trimmed.indexOf('=');
            if (eq >= 0) {
                if (trimmed.indexOf('=', eq + 1) >= 0) {
                    throw new IllegalArgumentException("Line " + lineNo + ": multiple '=' in parameter: " + trimmed);
                }
                String key = trimmed.substring(0, eq).trim();
                String value = trimmed.substring(eq + 1).trim();
                switch (key) {
                    case "car_cross" -> carCross = parseNonNegativeLong(value, key, lineNo);
                    case "boat_enter" -> boatEnter = parseNonNegativeLong(value, key, lineNo);
                    case "boat_pass" -> boatPass = parseNonNegativeLong(value, key, lineNo);
                    case "barrier_travel" -> barrierTravel = parseNonNegativeLong(value, key, lineNo);
                    case "span_travel" -> spanTravel = parseNonNegativeLong(value, key, lineNo);
                    case "stuck" -> stuck = parseStuck(value, lineNo);
                    default -> throw new IllegalArgumentException(
                            "Line " + lineNo + ": unknown parameter '" + key + "'");
                }
                continue;
            }

            String[] tokens = trimmed.split("\\s+");
            if ("car".equals(tokens[0])) {
                if (tokens.length != 4 || !"at".equals(tokens[2])) {
                    throw new IllegalArgumentException(
                            "Line " + lineNo + ": expected 'car <id> at <ms>', got: " + trimmed);
                }
                int id = parsePositiveInt(tokens[1], "car id", lineNo);
                long atMs = parseNonNegativeLong(tokens[3], "car time", lineNo);
                cars.add(new CarEvent(id, atMs, order++));
            } else if ("boat".equals(tokens[0])) {
                if (tokens.length == 4 && "at".equals(tokens[2])) {
                    int id = parsePositiveInt(tokens[1], "boat id", lineNo);
                    long atMs = parseNonNegativeLong(tokens[3], "boat time", lineNo);
                    boats.add(new BoatEvent(id, atMs, OptionalLong.empty(), order++));
                } else if (tokens.length == 8
                        && "at".equals(tokens[2])
                        && "turns".equals(tokens[4])
                        && "back".equals(tokens[5])
                        && "at".equals(tokens[6])) {
                    int id = parsePositiveInt(tokens[1], "boat id", lineNo);
                    long atMs = parseNonNegativeLong(tokens[3], "boat time", lineNo);
                    long turnBackMs = parseNonNegativeLong(tokens[7], "turn-back time", lineNo);
                    if (turnBackMs < atMs) {
                        throw new IllegalArgumentException(
                                "Line " + lineNo + ": turn-back time " + turnBackMs + " precedes arrival " + atMs);
                    }
                    boats.add(new BoatEvent(id, atMs, OptionalLong.of(turnBackMs), order++));
                } else {
                    throw new IllegalArgumentException(
                            "Line " + lineNo
                                    + ": expected 'boat <id> at <ms>' or 'boat <id> at <ms> turns back at <ms2>', got: "
                                    + trimmed);
                }
            } else {
                throw new IllegalArgumentException("Line " + lineNo + ": invalid scenario line: " + trimmed);
            }
        }

        return new Scenario(carCross, boatEnter, boatPass, barrierTravel, spanTravel, stuck, cars, boats);
    }

    private static Stuck parseStuck(String value, int lineNo) {
        if ("none".equals(value)) {
            return new Stuck.None();
        }
        String[] parts = value.split("\\s+");
        if (parts.length != 2) {
            throw new IllegalArgumentException(
                    "Line " + lineNo + ": expected 'none', 'barriers <1|2>', or 'span <1|2>', got: " + value);
        }
        int movement = parseMovement(parts[1], lineNo);
        return switch (parts[0]) {
            case "barriers" -> new Stuck.Barriers(movement);
            case "span" -> new Stuck.Span(movement);
            default -> throw new IllegalArgumentException(
                    "Line " + lineNo + ": unknown stuck target '" + parts[0] + "'");
        };
    }

    private static int parseMovement(String token, int lineNo) {
        int movement = parsePositiveInt(token, "stuck movement", lineNo);
        if (movement != 1 && movement != 2) {
            throw new IllegalArgumentException(
                    "Line " + lineNo + ": stuck movement must be 1 or 2, got: " + movement);
        }
        return movement;
    }

    private static int parsePositiveInt(String token, String field, int lineNo) {
        try {
            int value = Integer.parseInt(token);
            if (value < 1) {
                throw new IllegalArgumentException(
                        "Line " + lineNo + ": " + field + " must be >= 1, got: " + token);
            }
            return value;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(
                    "Line " + lineNo + ": invalid " + field + " '" + token + "'", e);
        }
    }

    private static long parseNonNegativeLong(String token, String field, int lineNo) {
        try {
            long value = Long.parseLong(token);
            if (value < 0L) {
                throw new IllegalArgumentException(
                        "Line " + lineNo + ": " + field + " must be non-negative, got: " + token);
            }
            return value;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(
                    "Line " + lineNo + ": invalid " + field + " '" + token + "'", e);
        }
    }
}
