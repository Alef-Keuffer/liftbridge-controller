package liftbridge;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.PriorityQueue;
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
 * <p>Implements: AS1, AS2, AS3, D4, D8, D9, D17
 */
final class ScenarioRunner {
    /** Quiet time before a run with no planned actions ends cleanly, in bridge ms (TEST.md, section 3.4). */
    static final long QUIET_TIME = 40_000L;

    /** Hard cap after the last time in the scenario file, in bridge ms (TEST.md, section 3.4). */
    static final long RUN_LIMIT = 300_000L;

    private static final Comparator<PlannedAction> ACTION_ORDER =
            Comparator.comparingLong(PlannedAction::dueNanos).thenComparingInt(PlannedAction::order);

    /** Outcome of one scenario execution. */
    record Result(List<RunContext.Logged> trace, boolean timedOut) {
        Result {
            trace = List.copyOf(trace);
        }
    }

    /**
     * Optional single-thread callback notified as environment actions, hardware
     * replies, and controller log entries occur during a scenario run.
     */
    interface Observer {
        Observer NONE = new Observer() {};

        default void onTraceEntry(long bridgeMs, Entry scaledEntry) {}

        default void onCarArrive(long bridgeMs, int carId, boolean enterSent) {}

        default void onWaitingCarEnter(long bridgeMs, int carId) {}

        default void onCarReply(long bridgeMs, int carId, RoadReply reply) {}

        default void onCarLeave(long bridgeMs, int carId) {}

        default void onBoatArrive(long bridgeMs, int boatId) {}

        default void onBoatPassSent(long bridgeMs, int boatId) {}

        default void onBoatReply(long bridgeMs, int boatId, RiverReply reply) {}

        default void onBoatTurnBack(long bridgeMs, int boatId) {}

        default void onBoatLeave(long bridgeMs, int boatId) {}

        default void onRoadLightReply(long bridgeMs, Light light) {}

        default void onBoatSignalReply(long bridgeMs, Light signal) {}
    }

    private enum CarState { SCHEDULED, WAITING_AT_LIGHT, ENTER_IN_FLIGHT, ON_SPAN, DONE }

    private enum BoatState { SCHEDULED, AT_APPROACH, PASS_IN_FLIGHT, IN_CHANNEL, DONE }

    /** Next timed environment action with its due time, scenario-file tie-break order, and subject. */
    sealed interface PlannedAction {
        long dueNanos();

        int order();

        record CarArrive(long dueNanos, int order, CarTracker car) implements PlannedAction {
            public CarArrive {
                Objects.requireNonNull(car, "car");
            }
        }

        record CarLeave(long dueNanos, int order, CarTracker car) implements PlannedAction {
            public CarLeave {
                Objects.requireNonNull(car, "car");
            }
        }

        record BoatArrive(long dueNanos, int order, BoatTracker boat) implements PlannedAction {
            public BoatArrive {
                Objects.requireNonNull(boat, "boat");
            }
        }

        record BoatTurnBack(long dueNanos, int order, BoatTracker boat) implements PlannedAction {
            public BoatTurnBack {
                Objects.requireNonNull(boat, "boat");
            }
        }

        record BoatPass(long dueNanos, int order, BoatTracker boat) implements PlannedAction {
            public BoatPass {
                Objects.requireNonNull(boat, "boat");
            }
        }

        record BoatLeave(long dueNanos, int order, BoatTracker boat) implements PlannedAction {
            public BoatLeave {
                Objects.requireNonNull(boat, "boat");
            }
        }
    }

    /** Per-car lifecycle state for one scenario run (TEST.md, section 3.1). */
    static final class CarTracker {
        private final int id;
        private final int order;
        private final long arriveNanos;
        private CarState state = CarState.SCHEDULED;
        private long leaveDueNanos;

        CarTracker(int order, long arriveNanos) {
            this(order + 1, order, arriveNanos);
        }

        CarTracker(int id, int order, long arriveNanos) {
            this.id = id;
            this.order = order;
            this.arriveNanos = arriveNanos;
        }

        int id() {
            return id;
        }

        int order() {
            return order;
        }

        long arriveNanos() {
            return arriveNanos;
        }

        void startEnter() {
            state = CarState.ENTER_IN_FLIGHT;
        }

        void waitAtLight() {
            state = CarState.WAITING_AT_LIGHT;
        }

        void markEntered(long leaveDueNanos) {
            state = CarState.ON_SPAN;
            this.leaveDueNanos = leaveDueNanos;
        }

        void markStopped() {
            state = CarState.WAITING_AT_LIGHT;
        }

        void markDone() {
            state = CarState.DONE;
        }

        boolean hasPlannedAction() {
            return switch (state) {
                case SCHEDULED, ENTER_IN_FLIGHT, ON_SPAN -> true;
                case WAITING_AT_LIGHT, DONE -> false;
            };
        }

        Optional<PlannedAction> nextPlannedAction() {
            return switch (state) {
                case SCHEDULED -> Optional.of(new PlannedAction.CarArrive(arriveNanos, order, this));
                case ON_SPAN -> Optional.of(new PlannedAction.CarLeave(leaveDueNanos, order, this));
                case WAITING_AT_LIGHT, ENTER_IN_FLIGHT, DONE -> Optional.empty();
            };
        }
    }

    /**
     * Tracks cars across a run, keeping cars waiting at the road light in strict
     * FIFO arrival order {@code (arriveNanos, order)} even when multiple in-flight
     * {@code Enter} attempts receive {@code Stopped} (TEST.md, section 3.1).
     */
    static final class RoadCars {
        private static final Comparator<CarTracker> ARRIVAL_ORDER =
                Comparator.comparingLong(CarTracker::arriveNanos).thenComparingInt(CarTracker::order);

        private final List<CarTracker> all;
        private final PriorityQueue<CarTracker> waiting = new PriorityQueue<>(ARRIVAL_ORDER);
        private final Deque<CarTracker> inFlight = new ArrayDeque<>();

        RoadCars(List<CarTracker> cars) {
            this.all = List.copyOf(cars);
        }

        List<CarTracker> all() {
            return all;
        }

        boolean hasWaiting() {
            return !waiting.isEmpty();
        }

        boolean hasPlannedAction() {
            if (!inFlight.isEmpty()) {
                return true;
            }
            for (CarTracker car : all) {
                if (car.hasPlannedAction()) {
                    return true;
                }
            }
            return false;
        }

        void onArrive(CarTracker car, boolean enterSent) {
            if (enterSent) {
                car.startEnter();
                inFlight.addLast(car);
            } else {
                car.waitAtLight();
                waiting.add(car);
            }
        }

        CarTracker startNextWaiting() {
            if (waiting.isEmpty()) {
                throw new IllegalStateException("No waiting car available to send Enter");
            }
            CarTracker car = waiting.remove();
            car.startEnter();
            inFlight.addLast(car);
            return car;
        }

        CarTracker onEntered(long leaveDueNanos) {
            CarTracker car = pollInFlight("Entered");
            car.markEntered(leaveDueNanos);
            return car;
        }

        CarTracker onStopped() {
            CarTracker car = pollInFlight("Stopped");
            car.markStopped();
            waiting.add(car);
            return car;
        }

        private CarTracker pollInFlight(String replyName) {
            if (inFlight.isEmpty()) {
                throw new IllegalStateException("Received " + replyName + " with no in-flight Enter");
            }
            return inFlight.removeFirst();
        }
    }

    /** Per-boat lifecycle state for one scenario run (TEST.md, section 3.1). */
    private static final class BoatTracker {
        private final int id;
        private final int order;
        private final long arriveNanos;
        private final OptionalLong turnBackNanos;
        private BoatState state = BoatState.SCHEDULED;
        private long becameFirstNanos;
        private OptionalLong passDueNanos = OptionalLong.empty();
        private long leaveDueNanos;

        BoatTracker(int id, int order, long arriveNanos, OptionalLong turnBackNanos) {
            this.id = id;
            this.order = order;
            this.arriveNanos = arriveNanos;
            this.turnBackNanos = turnBackNanos;
        }

        int id() {
            return id;
        }

        void markAtApproach(long nowNanos, boolean isFirst) {
            state = BoatState.AT_APPROACH;
            if (isFirst) {
                becameFirstNanos = nowNanos;
            }
        }

        void becomeFirst(long nowNanos) {
            becameFirstNanos = nowNanos;
        }

        boolean isAtApproach() {
            return state == BoatState.AT_APPROACH;
        }

        boolean canPlanPass() {
            return state == BoatState.AT_APPROACH && passDueNanos.isEmpty();
        }

        boolean hasPlannedPass() {
            return state == BoatState.AT_APPROACH && passDueNanos.isPresent();
        }

        void planPass(long signalGreenNanos, long boatEnterNanos) {
            passDueNanos = OptionalLong.of(Math.max(signalGreenNanos, becameFirstNanos) + boatEnterNanos);
        }

        void cancelPlannedPass() {
            passDueNanos = OptionalLong.empty();
        }

        void startPass() {
            passDueNanos = OptionalLong.empty();
            state = BoatState.PASS_IN_FLIGHT;
        }

        void markPassed(long leaveDueNanos) {
            passDueNanos = OptionalLong.empty();
            state = BoatState.IN_CHANNEL;
            this.leaveDueNanos = leaveDueNanos;
        }

        void markStopped() {
            passDueNanos = OptionalLong.empty();
            state = BoatState.AT_APPROACH;
        }

        void markDone() {
            passDueNanos = OptionalLong.empty();
            state = BoatState.DONE;
        }

        boolean hasPlannedAction() {
            return switch (state) {
                case SCHEDULED, PASS_IN_FLIGHT, IN_CHANNEL -> true;
                case AT_APPROACH -> passDueNanos.isPresent() || turnBackNanos.isPresent();
                case DONE -> false;
            };
        }

        Optional<PlannedAction> nextPlannedAction() {
            return switch (state) {
                case SCHEDULED -> Optional.of(new PlannedAction.BoatArrive(arriveNanos, order, this));
                case AT_APPROACH -> nextApproachAction();
                case IN_CHANNEL -> Optional.of(new PlannedAction.BoatLeave(leaveDueNanos, order, this));
                case PASS_IN_FLIGHT, DONE -> Optional.empty();
            };
        }

        private Optional<PlannedAction> nextApproachAction() {
            if (turnBackNanos.isPresent()
                    && (passDueNanos.isEmpty()
                            || turnBackNanos.getAsLong() <= passDueNanos.getAsLong())) {
                return Optional.of(new PlannedAction.BoatTurnBack(turnBackNanos.getAsLong(), order, this));
            }
            if (passDueNanos.isPresent()) {
                return Optional.of(new PlannedAction.BoatPass(passDueNanos.getAsLong(), order, this));
            }
            return Optional.empty();
        }
    }

    private final Bridge bridge;
    private final RunContext context;
    private final long speed;
    private final Observer observer;
    private final long carCrossNanos;
    private final long boatEnterNanos;
    private final long boatPassNanos;
    private final long quietNanos;
    private final long runLimitNanos;

    private final RoadCars roadCars;
    private final List<BoatTracker> boats = new ArrayList<>();
    private final Deque<BoatTracker> boatsAtApproach = new ArrayDeque<>();
    private final Deque<BoatTracker> inFlightPasses = new ArrayDeque<>();

    // Initial rest state (SPEC.md, AS3; TEST.md, section 3.1).
    private Light roadLight = Light.Green;
    private Light boatSignal = Light.Red;
    private long signalGreenNanos;
    private long lastEnvActionNanos;
    private int observedTraceCount;

    private ScenarioRunner(Scenario scenario, long speed, Bridge bridge, RunContext context, Observer observer) {
        this.bridge = bridge;
        this.context = context;
        this.speed = speed;
        this.observer = Objects.requireNonNull(observer, "observer");
        this.carCrossNanos = scaleToNanos(scenario.carCrossMs(), speed);
        this.boatEnterNanos = scaleToNanos(scenario.boatEnterMs(), speed);
        this.boatPassNanos = scaleToNanos(scenario.boatPassMs(), speed);
        this.quietNanos = scaleToNanos(QUIET_TIME, speed);
        this.runLimitNanos = scaleToNanos(scenario.lastScenarioTimeMs() + RUN_LIMIT, speed);

        List<CarTracker> carTrackers = new ArrayList<>();
        for (Scenario.CarEvent car : scenario.cars()) {
            carTrackers.add(new CarTracker(car.id(), car.order(), scaleToNanos(car.atMs(), speed)));
        }
        this.roadCars = new RoadCars(carTrackers);

        for (Scenario.BoatEvent boat : scenario.boats()) {
            OptionalLong turnBackNanos = boat.turnsBackAtMs().isPresent()
                    ? OptionalLong.of(scaleToNanos(boat.turnsBackAtMs().getAsLong(), speed))
                    : OptionalLong.empty();
            boats.add(new BoatTracker(boat.id(), boat.order(), scaleToNanos(boat.atMs(), speed), turnBackNanos));
        }
    }

    /**
     * Runs {@code scenario} on the calling thread at {@code speed} times real time,
     * stopping {@link Bridge} before returning.
     */
    static Result run(Scenario scenario, long speed) {
        return run(scenario, speed, Observer.NONE);
    }

    /**
     * Runs {@code scenario} on the calling thread at {@code speed} times real time,
     * notifying {@code observer} as steps occur and stopping {@link Bridge} before returning.
     */
    static Result run(Scenario scenario, long speed, Observer observer) {
        Objects.requireNonNull(scenario, "scenario");
        Objects.requireNonNull(observer, "observer");
        Timing scaledTiming = Timing.SPEC.faster(speed);
        Bridge.HardwareConfig scaledHw = scenario.hardwareConfig(speed);
        RunContext context = new RunContext();
        Bridge bridge = Bridge.start(scaledTiming, scaledHw, context);
        ScenarioRunner runner = new ScenarioRunner(scenario, speed, bridge, context, observer);
        boolean timedOut = false;
        try {
            timedOut = runner.drive();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Test driver interrupted while running scenario", e);
        } finally {
            bridge.stop();
            runner.flushObservedTrace();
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
            case Entry.RoadOutput out when out.output() instanceof RoadOut.StartTimer timer ->
                    new Entry.RoadOutput(new RoadOut.StartTimer(scaleTimerMs(timer.ms(), speed)));
            case Entry.RiverOutput out when out.output() instanceof RiverOut.StartTimer timer ->
                    new Entry.RiverOutput(new RiverOut.StartTimer(scaleTimerMs(timer.ms(), speed)));
            case Entry.SpanOutput out when out.output() instanceof SpanOut.StartTimer timer ->
                    new Entry.SpanOutput(new SpanOut.StartTimer(scaleTimerMs(timer.ms(), speed)));
            case Entry.RoadOutput ignored -> entry;
            case Entry.RiverOutput ignored -> entry;
            case Entry.SpanOutput ignored -> entry;
            case Entry.RoadInput ignored -> entry;
            case Entry.RiverInput ignored -> entry;
            case Entry.SpanInput ignored -> entry;
        };
    }

    private static long scaleTimerMs(long realMs, long speed) {
        return Math.multiplyExact(realMs, speed);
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
            flushObservedTrace();
            drainAllReplies();
            ensureFirstBoatPassPlanned();

            long now = context.elapsedNanos();
            if (now > runLimitNanos) {
                return true;
            }

            if (roadLight == Light.Green && roadCars.hasWaiting()) {
                boolean sent = sendWhileDraining(bridge::tryEnter, () -> roadLight == Light.Green);
                if (sent) {
                    CarTracker car = roadCars.startNextWaiting();
                    observer.onWaitingCarEnter(nowBridgeMs(), car.id());
                } else if (context.elapsedNanos() > runLimitNanos) {
                    return true;
                }
                continue;
            }

            Optional<PlannedAction> nextAction = nextPlannedAction();
            if (nextAction.isPresent() && nextAction.get().dueNanos() <= now) {
                executeAction(nextAction.get());
                continue;
            }

            flushObservedTrace();

            if (!hasPlannedAction()) {
                long lastActivity = Math.max(context.lastLoggedNanos(), lastEnvActionNanos);
                long quietDeadline = lastActivity + quietNanos;
                if (now >= quietDeadline) {
                    return false;
                }
                long waitNanos = Math.min(RunContext.POLL_NANOS, quietDeadline - now);
                TimeUnit.NANOSECONDS.sleep(waitNanos);
                continue;
            }

            long waitNanos = nextAction
                    .map(action -> Math.min(RunContext.POLL_NANOS, Math.max(0L, action.dueNanos() - now)))
                    .orElse(RunContext.POLL_NANOS);
            TimeUnit.NANOSECONDS.sleep(waitNanos);
        }
    }

    private void flushObservedTrace() {
        if (observer == Observer.NONE) {
            return;
        }
        List<RunContext.Logged> trace = context.trace();
        while (observedTraceCount < trace.size()) {
            RunContext.Logged logged = trace.get(observedTraceCount++);
            long bridgeMs = toBridgeMs(logged.elapsedNanos(), speed);
            observer.onTraceEntry(bridgeMs, scaleEntryForLog(logged.entry(), speed));
        }
    }

    private long nowBridgeMs() {
        return toBridgeMs(context.elapsedNanos(), speed);
    }

    private Optional<PlannedAction> nextPlannedAction() {
        Optional<PlannedAction> earliest = Optional.empty();
        for (CarTracker car : roadCars.all()) {
            earliest = earlierOf(earliest, car.nextPlannedAction());
        }
        for (BoatTracker boat : boats) {
            earliest = earlierOf(earliest, boat.nextPlannedAction());
        }
        return earliest;
    }

    private static Optional<PlannedAction> earlierOf(
            Optional<PlannedAction> best, Optional<PlannedAction> candidate) {
        if (candidate.isEmpty()) {
            return best;
        }
        if (best.isEmpty() || ACTION_ORDER.compare(candidate.get(), best.get()) < 0) {
            return candidate;
        }
        return best;
    }

    private void executeAction(PlannedAction action) throws InterruptedException {
        // Drain replies immediately before sending so an already-delivered Red is applied first.
        drainAllReplies();
        ensureFirstBoatPassPlanned();

        switch (action) {
            case PlannedAction.CarArrive arrive -> {
                boolean sent = roadLight == Light.Green
                        && sendWhileDraining(bridge::tryEnter, () -> roadLight == Light.Green);
                roadCars.onArrive(arrive.car(), sent);
                observer.onCarArrive(nowBridgeMs(), arrive.car().id(), sent);
            }
            case PlannedAction.CarLeave leave -> {
                if (sendWhileDraining(bridge::tryLeaveRoad, () -> true)) {
                    leave.car().markDone();
                    observer.onCarLeave(nowBridgeMs(), leave.car().id());
                }
            }
            case PlannedAction.BoatArrive arrive -> {
                if (sendWhileDraining(bridge::tryArrive, () -> true)) {
                    boolean wasEmpty = boatsAtApproach.isEmpty();
                    boatsAtApproach.addLast(arrive.boat());
                    arrive.boat().markAtApproach(context.elapsedNanos(), wasEmpty);
                    observer.onBoatArrive(nowBridgeMs(), arrive.boat().id());
                    ensureFirstBoatPassPlanned();
                }
            }
            case PlannedAction.BoatTurnBack turnBack -> {
                BoatTracker boat = turnBack.boat();
                if (!boat.isAtApproach()) {
                    return;
                }
                if (sendWhileDraining(bridge::tryTurnBack, () -> true)) {
                    boolean wasFirst = !boatsAtApproach.isEmpty() && boatsAtApproach.getFirst() == boat;
                    boatsAtApproach.remove(boat);
                    boat.markDone();
                    observer.onBoatTurnBack(nowBridgeMs(), boat.id());
                    if (wasFirst && !boatsAtApproach.isEmpty()) {
                        boatsAtApproach.getFirst().becomeFirst(context.elapsedNanos());
                        ensureFirstBoatPassPlanned();
                    }
                }
            }
            case PlannedAction.BoatPass pass -> {
                BoatTracker boat = pass.boat();
                if (!boat.hasPlannedPass() || boatSignal != Light.Green) {
                    return;
                }
                boolean sent = sendWhileDraining(
                        bridge::tryPass,
                        () -> boat.hasPlannedPass() && boatSignal == Light.Green);
                if (sent) {
                    boat.startPass();
                    inFlightPasses.addLast(boat);
                    observer.onBoatPassSent(nowBridgeMs(), boat.id());
                }
            }
            case PlannedAction.BoatLeave leave -> {
                if (sendWhileDraining(bridge::tryLeaveRiver, () -> true)) {
                    leave.boat().markDone();
                    observer.onBoatLeave(nowBridgeMs(), leave.boat().id());
                }
            }
        }
    }

    /**
     * Drains every queued reply from both road and river reply queues until both
     * are simultaneously empty (TEST.md, section 3.1).
     */
    private boolean drainAllReplies() {
        boolean drainedAnyOverall = false;
        boolean drainedInPass;
        do {
            drainedInPass = false;
            Optional<RoadReply> roadReply;
            while ((roadReply = bridge.pollRoadReply()).isPresent()) {
                drainedInPass = true;
                drainedAnyOverall = true;
                handleRoadReply(roadReply.get());
            }
            Optional<RiverReply> riverReply;
            while ((riverReply = bridge.pollRiverReply()).isPresent()) {
                drainedInPass = true;
                drainedAnyOverall = true;
                handleRiverReply(riverReply.get());
            }
        } while (drainedInPass);
        return drainedAnyOverall;
    }

    private void handleRoadReply(RoadReply reply) {
        switch (reply) {
            case Green -> {
                roadLight = Light.Green;
                observer.onRoadLightReply(nowBridgeMs(), Light.Green);
            }
            case Red -> {
                roadLight = Light.Red;
                observer.onRoadLightReply(nowBridgeMs(), Light.Red);
            }
            case Entered -> {
                CarTracker car = roadCars.onEntered(context.elapsedNanos() + carCrossNanos);
                observer.onCarReply(nowBridgeMs(), car.id(), RoadReply.Entered);
            }
            case Stopped -> {
                CarTracker car = roadCars.onStopped();
                observer.onCarReply(nowBridgeMs(), car.id(), RoadReply.Stopped);
            }
        }
    }

    private void handleRiverReply(RiverReply reply) {
        switch (reply) {
            case Green -> {
                boatSignal = Light.Green;
                signalGreenNanos = context.elapsedNanos();
                observer.onBoatSignalReply(nowBridgeMs(), Light.Green);
            }
            case Red -> {
                boatSignal = Light.Red;
                for (BoatTracker boat : boatsAtApproach) {
                    boat.cancelPlannedPass();
                }
                observer.onBoatSignalReply(nowBridgeMs(), Light.Red);
            }
            case Passed -> {
                BoatTracker boat = pollInFlightPass("Passed");
                boolean wasFirst = !boatsAtApproach.isEmpty() && boatsAtApproach.getFirst() == boat;
                boatsAtApproach.remove(boat);
                boat.markPassed(context.elapsedNanos() + boatPassNanos);
                if (wasFirst && !boatsAtApproach.isEmpty()) {
                    boatsAtApproach.getFirst().becomeFirst(context.elapsedNanos());
                }
                observer.onBoatReply(nowBridgeMs(), boat.id(), RiverReply.Passed);
            }
            case Stopped -> {
                BoatTracker boat = pollInFlightPass("Stopped");
                boat.markStopped();
                observer.onBoatReply(nowBridgeMs(), boat.id(), RiverReply.Stopped);
            }
        }
    }

    private BoatTracker pollInFlightPass(String replyName) {
        if (inFlightPasses.isEmpty()) {
            throw new IllegalStateException("Received " + replyName + " with no in-flight Pass");
        }
        return inFlightPasses.removeFirst();
    }

    private void ensureFirstBoatPassPlanned() {
        if (boatSignal != Light.Green || boatsAtApproach.isEmpty()) {
            return;
        }
        BoatTracker first = boatsAtApproach.getFirst();
        if (first.canPlanPass()) {
            first.planPass(signalGreenNanos, boatEnterNanos);
        }
    }

    private boolean sendWhileDraining(BooleanSupplier trySend, BooleanSupplier stillValid)
            throws InterruptedException {
        while (stillValid.getAsBoolean()) {
            if (trySend.getAsBoolean()) {
                lastEnvActionNanos = context.elapsedNanos();
                return true;
            }
            boolean drained = drainAllReplies();
            if (!stillValid.getAsBoolean()) {
                return false;
            }
            if (context.elapsedNanos() > runLimitNanos) {
                return false;
            }
            if (drained) {
                if (Thread.interrupted()) {
                    throw new InterruptedException("Test driver interrupted while sending");
                }
                Thread.onSpinWait();
            } else {
                TimeUnit.NANOSECONDS.sleep(RunContext.POLL_NANOS);
            }
        }
        return false;
    }

    private boolean hasPlannedAction() {
        if (roadCars.hasPlannedAction() || !inFlightPasses.isEmpty()) {
            return true;
        }
        for (BoatTracker boat : boats) {
            if (boat.hasPlannedAction()) {
                return true;
            }
        }
        return false;
    }
}
