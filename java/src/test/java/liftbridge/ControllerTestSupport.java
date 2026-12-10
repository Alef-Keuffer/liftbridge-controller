package liftbridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.function.BiFunction;
import java.util.function.Function;

/**
 * Shared assertions for deterministic controller decision-function unit tests
 * (TEST.md, Criteria 1 and 4).
 */
final class ControllerTestSupport {
    private ControllerTestSupport() {}

    static <S, I, D> void assertIgnored(
            S state,
            List<I> ignoredInputs,
            BiFunction<S, I, D> step,
            Function<D, S> nextState,
            Function<D, List<?>> outputs,
            Function<S, ?> modeLabel) {
        for (I input : ignoredInputs) {
            D decision = step.apply(state, input);
            Object mode = modeLabel.apply(state);
            assertEquals(state, nextState.apply(decision), mode + " should ignore " + input);
            assertTrue(
                    outputs.apply(decision).isEmpty(),
                    mode + " should emit nothing on " + input);
        }
    }
}
