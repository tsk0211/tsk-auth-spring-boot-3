package dev.tsk.genericauth.adapt.plan;

import dev.tsk.auth.core.model.SubscriptionInfo;
import dev.tsk.auth.core.port.SubscriptionPort;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

import java.util.OptionalInt;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The application's {@link SubscriptionPort}: its own billing answers "may this user sign in, and how many sessions
 * and API keys may they have". Here every account is on the free plan with a limit of three API keys, and an account
 * can be put on hold, which refuses its sign-ins. The library's {@code TskSubscriptionService} (which reads plans from
 * the database) steps aside.
 */
@Component
public class AdaptSubscriptionPort implements SubscriptionPort, AdaptCounted {

    public static final int MAX_API_KEYS = 3;

    private final Set<String> onHold = ConcurrentHashMap.newKeySet();
    private final AdaptCalls calls = new AdaptCalls();

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public SubscriptionInfo getForUser(String userId) {
        calls.hit("getForUser");
        SubscriptionInfo free = SubscriptionInfo.freeTier(userId);
        return onHold.contains(userId)
                ? new SubscriptionInfo(userId, free.getPlanId(), SubscriptionInfo.Status.EXPIRED, null)
                : free;
    }

    @Override
    public boolean canCreateSession(String userId, int currentSessionCount) {
        calls.hit("canCreateSession");
        return true;
    }

    @Override
    public OptionalInt maxApiKeys(String userId) {
        calls.hit("maxApiKeys");
        return OptionalInt.of(MAX_API_KEYS);
    }

    /** Puts the account on hold (its next sign-in is refused) or takes it off. */
    public void hold(String userId, boolean held) {
        if (held) onHold.add(userId);
        else onHold.remove(userId);
    }
}
