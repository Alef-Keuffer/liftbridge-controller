package liftbridge;

import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.BlockingQueue;

import liftbridge.Messages.Light;
import liftbridge.Messages.RiverHardwareIn;
import liftbridge.Messages.RiverIn;
import liftbridge.Messages.RiverReply;

/**
 * Fake river hardware active object (SPEC.md, C2, D4, D12, D17, AS2, AS3, AS11, section 3.4).
 *
 * <p>Tracks the boat signal ({@link Light#Red} at rest), approach boat count ({@code 0}),
 * and channel boat count ({@code 0}). Does not depend on {@link Timing} (SPEC.md, Figure 7).
 *
 * <p>Implements: C2, D4, D12, D17, AS2, AS3, AS11
 */
public final class RiverHardware {
    private RiverHardware() {}

    /** Runs the fake river hardware loop on its dedicated OS thread until {@code context.stopped()}. */
    public static void run(
            BlockingQueue<RiverHardwareIn> inbox,
            BlockingQueue<RiverIn> toRiver,
            BlockingQueue<RiverReply> toBoats,
            RunContext context) {
        Objects.requireNonNull(inbox, "inbox");
        Objects.requireNonNull(toRiver, "toRiver");
        Objects.requireNonNull(toBoats, "toBoats");
        Objects.requireNonNull(context, "context");

        Light boatSignal = Light.Red;
        int approachBoats = 0;
        int channelBoats = 0;

        while (!context.stopped()) {
            Optional<RiverHardwareIn> next = context.poll(inbox);
            if (next.isEmpty()) {
                continue;
            }
            RiverHardwareIn msg = next.get();

            switch (msg) {
                case RiverHardwareIn.Signal signalCmd -> {
                    boatSignal = signalCmd.light();
                    if (boatSignal == Light.Green) {
                        context.send(toBoats, RiverReply.Green);
                    } else {
                        context.send(toBoats, RiverReply.Red);
                        context.send(toRiver, RiverIn.SignalRed);
                    }
                }
                case RiverHardwareIn.Arrive arrive -> {
                    approachBoats++;
                    if (approachBoats == 1) {
                        context.send(toRiver, RiverIn.ApproachOccupied);
                    }
                }
                case RiverHardwareIn.TurnBack turnBack -> {
                    if (approachBoats > 0) {
                        approachBoats--;
                        if (approachBoats == 0) {
                            context.send(toRiver, RiverIn.ApproachClear);
                        }
                    }
                }
                case RiverHardwareIn.Pass pass -> {
                    if (boatSignal == Light.Green) {
                        if (approachBoats > 0) {
                            approachBoats--;
                            if (approachBoats == 0) {
                                context.send(toRiver, RiverIn.ApproachClear);
                            }
                        }
                        channelBoats++;
                        if (channelBoats == 1) {
                            context.send(toRiver, RiverIn.ChannelOccupied);
                        }
                        context.send(toBoats, RiverReply.Passed);
                    } else {
                        context.send(toBoats, RiverReply.Stopped);
                    }
                }
                case RiverHardwareIn.Leave leave -> {
                    if (channelBoats > 0) {
                        channelBoats--;
                        if (channelBoats == 0) {
                            context.send(toRiver, RiverIn.ChannelClear);
                        }
                    }
                }
            }
        }
    }
}
