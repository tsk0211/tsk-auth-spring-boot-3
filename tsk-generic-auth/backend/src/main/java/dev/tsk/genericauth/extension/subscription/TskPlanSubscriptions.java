package dev.tsk.genericauth.extension.subscription;

import dev.tsk.auth.core.model.PlanVersion;
import dev.tsk.auth.core.model.SubscriptionInfo;
import dev.tsk.auth.core.model.SubscriptionPlan;
import dev.tsk.auth.core.port.PlanCatalog;
import dev.tsk.auth.core.port.SubscriptionPort;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.Optional;
import java.util.OptionalInt;

/**
 * Session and API-key limits from the library's plans (kept in the database and managed through its plan admin API),
 * with the user's plan coming from a {@link TskPlanResolver}. A user whose plan is unknown is on the free plan.
 *
 * <p>Never throws: the port's contract is that a failing lookup must not block a login, so any error means "free".
 */
public class TskPlanSubscriptions implements SubscriptionPort {

    private static final Logger log = LoggerFactory.getLogger(TskPlanSubscriptions.class);
    static final String FREE = "free";

    private final PlanCatalog catalog;
    private final TskPlanResolver plans;

    public TskPlanSubscriptions(PlanCatalog catalog, TskPlanResolver plans) {
        this.catalog = catalog;
        this.plans = plans;
    }

    @Override
    public SubscriptionInfo getForUser(String userId) {
        try {
            String planId = plans.planIdFor(userId);
            if (planId == null || catalog.plan(planId).isEmpty()) return SubscriptionInfo.freeTier(userId);
            return new SubscriptionInfo(userId, planId, SubscriptionInfo.Status.ACTIVE, null);
        } catch (RuntimeException e) {
            log.warn("[generic-auth] Plan lookup failed for a user, treating them as {}: {}", FREE, e.toString());
            return SubscriptionInfo.freeTier(userId);
        }
    }

    @Override
    public boolean canCreateSession(String userId, int currentSessionCount) {
        return limits(userId).map(p -> !p.isSessionLimitReached(currentSessionCount)).orElse(true);
    }

    @Override
    public OptionalInt maxApiKeys(String userId) {
        return limits(userId).map(p -> OptionalInt.of(p.getMaxApiKeys())).orElseGet(OptionalInt::empty);
    }

    private Optional<SubscriptionPlan> limits(String userId) {
        try {
            return catalog.current(getForUser(userId).getPlanId()).map(PlanVersion::limits);
        } catch (RuntimeException e) {
            log.warn("[generic-auth] Plan limits could not be read: {}", e.toString());
            return Optional.empty();
        }
    }
}
