package liftbridge;

/**
 * Required timing constants from SPEC.md, section 2.2, and speed-scaled
 * controller times passed when the bridge starts (SPEC.md, D9; TEST.md, section 3.4).
 *
 * <p>Implements: D9
 */
public record Timing(long barrierTime, long spanTime, long boatGiveUp, long roadMinOpen) {
    public static final long MILLIS_PER_SECOND = 1_000L;

    public static final long BARRIER_TIME = 5_000L;
    public static final long SPAN_TIME = 20_000L;
    public static final long CROSSING_TIME = 10_000L;
    public static final long BOAT_WAIT_LIMIT = Math.max(BARRIER_TIME, CROSSING_TIME) + SPAN_TIME;
    public static final long ROAD_REOPEN_LIMIT = SPAN_TIME + BARRIER_TIME;
    public static final long BOAT_GIVE_UP = 20_000L;
    public static final long ROAD_MIN_OPEN = 30_000L;
    public static final long NEXT_BOAT_LIMIT = ROAD_REOPEN_LIMIT + ROAD_MIN_OPEN + BOAT_WAIT_LIMIT;

    /** Real-time specification timings (SPEC.md, section 2.2). */
    public static final Timing SPEC = new Timing(BARRIER_TIME, SPAN_TIME, BOAT_GIVE_UP, ROAD_MIN_OPEN);

    public Timing {
        if (barrierTime <= 0L || spanTime <= 0L || boatGiveUp <= 0L || roadMinOpen <= 0L) {
            throw new IllegalArgumentException("All timing values must be positive");
        }
    }

    /**
     * Scales these controller times by {@code speed} for accelerated testing
     * (TEST.md, section 3.4). {@code speed} must be positive and divide {@link #MILLIS_PER_SECOND}.
     */
    public Timing faster(long speed) {
        if (speed <= 0L || MILLIS_PER_SECOND % speed != 0L) {
            throw new IllegalArgumentException(
                    "speed must be positive and divide " + MILLIS_PER_SECOND + ", got: " + speed);
        }
        return new Timing(
                barrierTime / speed,
                spanTime / speed,
                boatGiveUp / speed,
                roadMinOpen / speed);
    }
}
