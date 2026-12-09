package liftbridge;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

import liftbridge.Messages.Entry;
import liftbridge.Messages.Light;
import liftbridge.Messages.RiverOut;
import liftbridge.Messages.RiverReply;
import liftbridge.Messages.RoadOut;
import liftbridge.Messages.RoadReply;
import liftbridge.Messages.SpanOut;

/**
 * Single-thread test driver that plays cars and boats against {@link Bridge}
 * at {@code speed} times real time and converts the resulting event log back
 * to bridge time (TEST.md, sections 3.1 and 3.4).
 *
 * <p>Implements: AS1, AS2, AS3, D4, D9, D17
 */
final class ScenarioRunner {
    /** Quiet time before a run with no planned actions ends cleanly, in bridge ms (TEST.md, section 3.4). */
    static final long QUIET_TIME = 40_000L;

    /** Hard cap after the last time in the scenario file, in bridge ms (TEST.md, section 3.4). */
    static final long RUN_LIMIT = 300_000L;

    private static final long WAIT_STEP_NANOS = 1_000_000L;
    private static final long RETRY_SLEEP_NANOS = 200_000L;

    /** Outcome of one scenario execution. */
    record Result(List<RunContext.Logged> trace, boolean timedOut) {
        Result {
            trace = List.copyOf(trace);
        }
    }

    private enum CarState { SCHEDULED, WAITING_AT_LIGHT, ENTER_IN_FLIGHT, ON_SPAN, DONE }

    private enum BoatState { SCHEDULED, AT_APPROACH, PASS_IN_FLIGHT, IN_CHANNEL, DONE }

    private enum ActionKind {
        CAR_ARRIVE,
        CAR_LEAVE,
        BOAT_ARRIVE,
        BOAT_TURN_BACK,
        BOAT_PASS,
        BOAT_LEAVE
    }

    private static final class CarTracker {
        final int order;
        final long arriveNanos;
        CarState state = CarState.SCHEDULED;
        long leaveDueNanos = Long.MAX_VALUE;

        CarTracker(int order, long arriveNanos) {
            this.order = order;
            this.arriveNanos = arriveNanos;
        }
    }

    private static final class BoatTracker {
        final int order;
        final long arriveNanos;
        final boolean hasTurnBack;
        final long turnBackNanos;
        BoatState state = BoatState.SCHEDULED;
        long becameFirstNanos = Long.MAX_VALUE;
        boolean passPlanned;
        long passDueNanos = Long.MAX_VALUE;
        long leaveDueNanos = Long.MAX_VALUE;

        BoatTracker(int order, long arriveNanos, boolean hasTurnBack, long turnBackNanos) {
            this.order = order;
            this.arriveNanos = arriveNanos;
            this.hasTurnBack = hasTurnBack;
            this.turnBackNanos = turnBackNanos;
        }
    }

    private final Bridge bridge;
    private final RunContext context;
    private final long carCrossNanos;
    private final long boatEnterNanos;
    private final long boatPassNanos;
    private final long quietNanos;
    private final long runLimitNanos;

    private final List<CarTracker> cars = new ArrayList<>();
    private final List<BoatTracker> boats = new ArrayList<>();
    private final Deque<CarTracker> waitingCars = new ArrayDeque<>();
    private final Deque<CarTracker> inFlightEnters = new ArrayDeque<>();
    private final Deque<BoatTracker> approachQueue = new ArrayDeque<>();
    private final Deque<BoatTracker> inFlightPasses = new ArrayDeque<>();

    // Initial rest state (SPEC.md, AS3; TEST.md, section 3.1).
    private Light roadLight = Light.Green;
    private Light boatSignal = Light.Red;
    private long signalGreenNanos;
    private long lastEnvActionNanos;

    private ScenarioRunner(Scenario scenario, long speed, Bridge bridge, RunContext context) {
        this.bridge = bridge;
        this.context = context;
        this.carCrossNanos = scaleToNanos(scenario.carCrossMs(), speed);
        this.boatEnterNanos = scaleToNanos(scenario.boatEnterMs(), speed);
        this.boatPassNanos = scaleToNanos(scenario.boatPassMs(), speed);
        this.quietNanos = scaleToNanos(QUIET_TIME, speed);
        this.runLimitNanos = scaleToNanos(scenario.lastScenarioTimeMs() + RUN_LIMIT, speed);

        for (Scenario.CarEvent car : scenario.cars()) {
            cars.add(new CarTracker(car.order(), scaleToNanos(car.atMs(), speed)));
        }
        for (Scenario.BoatEvent boat : scenario.boats()) {
            boolean hasTurnBack = boat.turnsBackAtMs().isPresent();
            long turnBackNanos = hasTurnBack
                    ? scaleToNanos(boat.turnsBackAtMs().getAsLong(), speed)
                    : Long.MAX_VALUE;
            boats.add(new BoatTracker(
                    boat.order(), scaleToNanos(boat.atMs(), speed), hasTurnBack, turnBackNanos));
        }
    }

    /**
     * Runs {@code scenario} on the calling thread at {@code speed} times real time,
     * stopping {@link Bridge} before returning.
     */
    static Result run(Scenario scenario, long speed) {
        Objects.requireNonNull(scenario, "scenario");
        Timing scaledTiming = Timing.SPEC.faster(speed);
        Bridge.HardwareConfig scaledHw = scenario.hardwareConfig(speed);
        RunContext context = new RunContext();
        Bridge bridge = Bridge.start(scaledTiming, scaledHw, context);
        boolean timedOut = false;
        try {
            ScenarioRunner runner = new ScenarioRunner(scenario, speed, bridge, context);
            timedOut = runner.drive();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Test driver interrupted while running scenario", e);
        } finally {
            bridge.stop();
        }
        return new Result(context.trace(), timedOut);
    }

    /**
     * Scales a bridge-time duration in milliseconds to real nanoseconds using integer
     * division (TEST.md, section 3.4).
     */
    static long scaleToNanos(long bridgeMs, long speed) {
        return Math.multiplyExact(bridgeMs / speed, RunContext.FINE_PER_MS);
    }

    /**
     * Converts a raw monotonic elapsed reading in nanoseconds back to bridge milliseconds:
     * multiplies by {@code speed} before integer division truncating toward zero
     * (TEST.md, section 3.4).
     */
    static long toBridgeMs(long elapsedNanos, long speed) {
        return Math.multiplyExact(elapsedNanos, speed) / RunContext.FINE_PER_MS;
    }

    /** Multiplies {@code StartTimer(ms)} durations back by {@code speed} for the actual log. */
    static Entry scaleEntryForLog(Entry entry, long speed) {
        Objects.requireNonNull(entry, "entry");
        return switch (entry) {
            case Entry.RoadOutput out -> out.output() instanceof RoadOut.StartTimer timer
                    ? new Entry.RoadOutput(new RoadOut.StartTimer(Math.multiplyExact(timer.ms(), speed)))
                    : entry;
            case Entry.RiverOutput out -> out.output() instanceof RiverOut.StartTimer timer
                    ? new Entry.RiverOutput(new RiverOut.StartTimer(Math.multiplyExact(timer.ms(), speed)))
                    : entry;
            case Entry.SpanOutput out -> out.output() instanceof SpanOut.StartTimer timer
                    ? new Entry.SpanOutput(new SpanOut.StartTimer(Math.multiplyExact(timer.ms(), speed)))
                    : entry;
            case Entry.RoadInput in -> entry;
            case Entry.RiverInput in -> entry;
            case Entry.SpanInput in -> entry;
        };
    }

    /**
     * Formats a completed run as an actual log in tracecheck's format: omits inter-controller
     * received copies, rescales {@code StartTimer} durations, and converts timestamps back to
     * bridge milliseconds (SPEC.md, section 3.1; TEST.md, section 3.4).
     */
    static String formatActualLog(List<RunContext.Logged> trace, long speed) {
        Objects.requireNonNull(trace, "trace");
        StringBuilder sb = new StringBuilder();
        for (RunContext.Logged logged : trace) {
            if (logged.entry().isReceivedCopy()) {
                continue;
            }
            String text = scaleEntryForLog(logged.entry(), speed).format();
            long bridgeMs = toBridgeMs(logged.elapsedNanos(), speed);
            sb.append(text).append("  # ").append(bridgeMs).append(" ms\n");
        }
        return sb.toString();
    }

    private boolean drive() throws InterruptedException {
        while (true) {
            drainAllReplies();
            ensureFirstBoatPassPlanned();

            if (roadLight == Light.Green && !waitingCars.isEmpty()) {
                CarTracker car = waitingCars.peekFirst();
                boolean sent = sendWhileDraining(bridge::tryEnter, () -> roadLight == Light.Green);
                if (sent) {
                    waitingCars.removeFirst();
                    car.state = CarState.ENTER_IN_FLIGHT;
                    inFlightEnters.addLast(car);
                }
                continue;
            }

            long now = context.elapsedNanos();
            if (now > runLimitNanos) {
                return true;
            }

            ActionKind nextKind = null;
            CarTracker nextCar = null;
            BoatTracker nextBoat = null;
            long nextDue = Long.MAX_VALUE;
            int nextOrder = Integer.MAX_VALUE;

            for (CarTracker car : cars) {
                if (car.state == CarState.SCHEDULED
                        && isEarlier(car.arriveNanos, car.order, nextDue, nextOrder)) {
                    nextKind = ActionKind.CAR_ARRIVE;
                    nextCar = car;
                    nextBoat = null;
                    nextDue = car.arriveNanos;
                    nextOrder = car.order;
                } else if (car.state == CarState.ON_SPAN
                        && isEarlier(car.leaveDueNanos, car.order, nextDue, nextOrder)) {
                    nextKind = ActionKind.CAR_LEAVE;
                    nextCar = car;
                    nextBoat = null;
                    nextDue = car.leaveDueNanos;
                    nextOrder = car.order;
                }
            }

            for (BoatTracker boat : boats) {
                if (boat.state == BoatState.SCHEDULED
                        && isEarlier(boat.arriveNanos, boat.order, nextDue, nextOrder)) {
                    nextKind = ActionKind.BOAT_ARRIVE;
                    nextCar = null;
                    nextBoat = boat;
                    nextDue = boat.arriveNanos;
                    nextOrder = boat.order;
                } else if (boat.state == BoatState.AT_APPROACH) {
                    if (boat.hasTurnBack
                            && isEarlier(boat.turnBackNanos, boat.order, nextDue, nextOrder)) {
                        nextKind = ActionKind.BOAT_TURN_BACK;
                        nextCar = null;
                        nextBoat = boat;
                        nextDue = boat.turnBackNanos;
                        nextOrder = boat.order;
                    }
                    if (boat.passPlanned
                            && isEarlier(boat.passDueNanos, boat.order, nextDue, nextOrder)) {
                        nextKind = ActionKind.BOAT_PASS;
                        nextCar = null;
                        nextBoat = boat;
                        nextDue = boat.passDueNanos;
                        nextOrder = boat.order;
                    }
                } else if (boat.state == BoatState.IN_CHANNEL
                        && isEarlier(boat.leaveDueNanos, boat.order, nextDue, nextOrder)) {
                    nextKind = ActionKind.BOAT_LEAVE;
                    nextCar = null;
                    nextBoat = boat;
                    nextDue = boat.leaveDueNanos;
                    nextOrder = boat.order;
                }
            }

            if (nextKind != null && nextDue <= now) {
                executeAction(nextKind, nextCar, nextBoat);
                continue;
            }

            if (!hasPlannedAction()) {
                long lastActivity = Math.max(context.lastLoggedNanos(), lastEnvActionNanos);
                long quietDeadline = lastActivity + quietNanos;
                if (now >= quietDeadline) {
                    return false;
                }
                long waitNanos = Math.min(WAIT_STEP_NANOS, quietDeadline - now);
                TimeUnit.NANOSECONDS.sleep(waitNanos);
                continue;
            }

            long waitNanos = nextKind != null
                    ? Math.min(WAIT_STEP_NANOS, Math.max(0L, nextDue - now))
                    : WAIT_STEP_NANOS;
            TimeUnit.NANOSECONDS.sleep(waitNanos);
        }
    }

    private void executeAction(ActionKind kind, CarTracker car, BoatTracker boat)
            throws InterruptedException {
        // Drain replies immediately before sending so an already-delivered Red is applied first.
        drainAllReplies();
        ensureFirstBoatPassPlanned();

        switch (kind) {
            case CAR_ARRIVE -> {
                if (roadLight == Light.Green) {
                    boolean sent = sendWhileDraining(bridge::tryEnter, () -> roadLight == Light.Green);
                    if (sent) {
                        car.state = CarState.ENTER_IN_FLIGHT;
                        inFlightEnters.addLast(car);
                    } else {
                        car.state = CarState.WAITING_AT_LIGHT;
                        waitingCars.addLast(car);
                    }
                } else {
                    car.state = CarState.WAITING_AT_LIGHT;
                    waitingCars.addLast(car);
                }
            }
            case CAR_LEAVE -> {
                if (sendWhileDraining(bridge::tryLeaveRoad, () -> true)) {
                    car.state = CarState.DONE;
                }
            }
            case BOAT_ARRIVE -> {
                if (sendWhileDraining(bridge::tryArrive, () -> true)) {
                    boat.state = BoatState.AT_APPROACH;
                    boolean wasEmpty = approachQueue.isEmpty();
                    approachQueue.addLast(boat);
                    if (wasEmpty) {
                        boat.becameFirstNanos = context.elapsedNanos();
                    }
                    ensureFirstBoatPassPlanned();
                }
            }
            case BOAT_TURN_BACK -> {
                if (boat.state != BoatState.AT_APPROACH) {
                    return;
                }
                if (sendWhileDraining(bridge::tryTurnBack, () -> true)) {
                    boolean wasFirst = approachQueue.peekFirst() == boat;
                    approachQueue.remove(boat);
                    boat.passPlanned = false;
                    boat.passDueNanos = Long.MAX_VALUE;
                    boat.state = BoatState.DONE;
                    if (wasFirst && !approachQueue.isEmpty()) {
                        approachQueue.peekFirst().becameFirstNanos = context.elapsedNanos();
                        ensureFirstBoatPassPlanned();
                    }
                }
            }
            case BOAT_PASS -> {
                if (boat.state != BoatState.AT_APPROACH || !boat.passPlanned || boatSignal != Light.Green) {
                    return;
                }
                boolean sent = sendWhileDraining(
                        bridge::tryPass,
                        () -> boat.state == BoatState.AT_APPROACH
                                && boat.passPlanned
                                && boatSignal == Light.Green);
                if (sent) {
                    boat.passPlanned = false;
                    boat.passDueNanos = Long.MAX_VALUE;
                    boat.state = BoatState.PASS_IN_FLIGHT;
                    inFlightPasses.addLast(boat);
                }
            }
            case BOAT_LEAVE -> {
                if (sendWhileDraining(bridge::tryLeaveRiver, () -> true)) {
                    boat.state = BoatState.DONE;
                }
            }
        }
    }

    /**
     * Drains every queued reply from both road and river reply queues until both
     * are simultaneously empty (TEST.md, section 3.1).
     */
    private void drainAllReplies() {
        boolean drainedAny;
        do {
            drainedAny = false;
            Optional<RoadReply> roadReply;
            while ((roadReply = bridge.pollRoadReply()).isPresent()) {
                drainedAny = true;
                handleRoadReply(roadReply.get());
            }
            Optional<RiverReply> riverReply;
            while ((riverReply = bridge.pollRiverReply()).isPresent()) {
                drainedAny = true;
                handleRiverReply(riverReply.get());
            }
        } while (drainedAny);
    }

    private void handleRoadReply(RoadReply reply) {
        switch (reply) {
            case Green -> roadLight = Light.Green;
            case Red -> roadLight = Light.Red;
            case Entered -> {
                CarTracker car = inFlightEnters.pollFirst();
                if (car == null) {
                    throw new IllegalStateException("Received Entered with no in-flight Enter");
                }
                car.state = CarState.ON_SPAN;
                car.leaveDueNanos = context.elapsedNanos() + carCrossNanos;
            }
            case Stopped -> {
                CarTracker car = inFlightEnters.pollFirst();
                if (car == null) {
                    throw new IllegalStateException("Received Stopped with no in-flight Enter");
                }
                car.state = CarState.WAITING_AT_LIGHT;
                waitingCars.addLast(car);
            }
        }
    }

    private void handleRiverReply(RiverReply reply) {
        switch (reply) {
            case Green -> {
                boatSignal = Light.Green;
                signalGreenNanos = context.elapsedNanos();
            }
            case Red -> {
                boatSignal = Light.Red;
                for (BoatTracker boat : approachQueue) {
                    boat.passPlanned = false;
                    boat.passDueNanos = Long.MAX_VALUE;
                }
            }
            case Passed -> {
                BoatTracker boat = inFlightPasses.pollFirst();
                if (boat == null) {
                    throw new IllegalStateException("Received Passed with no in-flight Pass");
                }
                boolean wasFirst = approachQueue.peekFirst() == boat;
                approachQueue.remove(boat);
                boat.passPlanned = false;
                boat.passDueNanos = Long.MAX_VALUE;
                boat.state = BoatState.IN_CHANNEL;
                boat.leaveDueNanos = context.elapsedNanos() + boatPassNanos;
                if (wasFirst && !approachQueue.isEmpty()) {
                    approachQueue.peekFirst().becameFirstNanos = context.elapsedNanos();
                }
            }
            case Stopped -> {
                BoatTracker boat = inFlightPasses.pollFirst();
                if (boat == null) {
                    throw new IllegalStateException("Received Stopped with no in-flight Pass");
                }
                boat.passPlanned = false;
                boat.passDueNanos = Long.MAX_VALUE;
                boat.state = BoatState.AT_APPROACH;
            }
        }
    }

    private void ensureFirstBoatPassPlanned() {
        if (boatSignal != Light.Green || approachQueue.isEmpty()) {
            return;
        }
        BoatTracker first = approachQueue.peekFirst();
        if (first.state == BoatState.AT_APPROACH && !first.passPlanned) {
            first.passPlanned = true;
            first.passDueNanos = Math.max(signalGreenNanos, first.becameFirstNanos) + boatEnterNanos;
        }
    }

    private boolean sendWhileDraining(BooleanSupplier trySend, BooleanSupplier stillValid)
            throws InterruptedException {
        while (stillValid.getAsBoolean()) {
            if (trySend.getAsBoolean()) {
                lastEnvActionNanos = context.elapsedNanos();
                return true;
            }
            drainAllReplies();
            if (!stillValid.getAsBoolean()) {
                return false;
            }
            if (context.elapsedNanos() > runLimitNanos) {
                return false;
            }
            TimeUnit.NANOSECONDS.sleep(RETRY_SLEEP_NANOS);
        }
        return false;
    }

    private boolean hasPlannedAction() {
        if (!inFlightEnters.isEmpty() || !inFlightPasses.isEmpty()) {
            return true;
        }
        for (CarTracker car : cars) {
            if (car.state == CarState.SCHEDULED
                    || car.state == CarState.ENTER_IN_FLIGHT
                    || car.state == CarState.ON_SPAN) {
                return true;
            }
        }
        for (BoatTracker boat : boats) {
            if (boat.state == BoatState.SCHEDULED
                    || boat.state == BoatState.PASS_IN_FLIGHT
                    || boat.state == BoatState.IN_CHANNEL) {
                return true;
            }
            if (boat.state == BoatState.AT_APPROACH && (boat.passPlanned || boat.hasTurnBack)) {
                return true;
            }
        }
        return false;
    }

    private static boolean isEarlier(long dueNanos, int order, long bestDueNanos, int bestOrder) {
        return dueNanos < bestDueNanos || (dueNanos == bestDueNanos && order < bestOrder);
    }
}
