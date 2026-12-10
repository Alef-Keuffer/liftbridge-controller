package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

/**
 * Verifies SPEC.md section 2.2 timing constants and speed scaling (TEST.md, section 3.4).
 *
 * <p>Verifies: D9
 */
class TimingTest {
    @Test
    void specConstantsAndDerivedLimitsMatchSpec() {
        assertEquals(1_000L, Timing.MILLIS_PER_SECOND);
        assertEquals(5_000L, Timing.BARRIER_TIME);
        assertEquals(20_000L, Timing.SPAN_TIME);
        assertEquals(10_000L, Timing.CROSSING_TIME);
        assertEquals(30_000L, Timing.BOAT_WAIT_LIMIT);
        assertEquals(25_000L, Timing.ROAD_REOPEN_LIMIT);
        assertEquals(20_000L, Timing.BOAT_GIVE_UP);
        assertEquals(30_000L, Timing.ROAD_MIN_OPEN);
        assertEquals(85_000L, Timing.NEXT_BOAT_LIMIT);
        assertEquals(new Timing(5_000L, 20_000L, 20_000L, 30_000L), Timing.SPEC);
    }

    @Test
    void fasterScalesExactDivisorsAndRejectsInvalidSpeeds() {
        Timing scaled = Timing.SPEC.faster(10L);
        assertEquals(500L, scaled.barrierTime());
        assertEquals(2_000L, scaled.spanTime());
        assertEquals(2_000L, scaled.boatGiveUp());
        assertEquals(3_000L, scaled.roadMinOpen());

        assertThrows(IllegalArgumentException.class, () -> assertNull(Timing.SPEC.faster(0L)));
        assertThrows(IllegalArgumentException.class, () -> assertNull(Timing.SPEC.faster(-10L)));
        assertThrows(IllegalArgumentException.class, () -> assertNull(Timing.SPEC.faster(3L)));
        assertThrows(IllegalArgumentException.class, () -> assertNull(Timing.SPEC.faster(1_001L)));
    }
}
