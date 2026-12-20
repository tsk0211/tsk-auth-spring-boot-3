package dev.tsk.genericauth.adapt.rules;

import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The accounts {@link AdaptPostRegistrationHook} has welcomed. Kept apart from the hook because the library wraps
 * the hook bean (to start email verification), so the hook itself cannot be looked up by its own class.
 */
@Component
public class AdaptWelcomeList {

    private final Set<String> welcomed = ConcurrentHashMap.newKeySet();

    void add(String email) {
        welcomed.add(email);
    }

    /** Whether the hook ran for the account with that email. */
    public boolean welcomed(String email) {
        return welcomed.contains(email);
    }

    public int size() {
        return welcomed.size();
    }
}
