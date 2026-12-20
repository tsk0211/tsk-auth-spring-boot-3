package dev.tsk.genericauth.extension.subscription;

import dev.tsk.genericauth.user.TskGenericUser;
import jakarta.persistence.EntityManager;

import java.util.Locale;

/**
 * Reads the plan from the user's own {@code plan} column (TskGenericUser.plan, FREE or PRO), so an administrator who
 * sets {@code "plan":"PRO"} on a user changes that user's limits at the next login.
 */
public class TskUserPlanResolver implements TskPlanResolver {

    private final EntityManager entityManager;

    public TskUserPlanResolver(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    public String planIdFor(String userId) {
        if (userId == null) return null;
        TskGenericUser user = entityManager.find(TskGenericUser.class, userId);
        if (user == null || user.getPlan() == null) return null;
        return user.getPlan().name().toLowerCase(Locale.ROOT);
    }
}
