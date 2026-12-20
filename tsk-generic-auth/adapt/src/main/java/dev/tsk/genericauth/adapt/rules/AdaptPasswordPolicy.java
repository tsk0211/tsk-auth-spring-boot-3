package dev.tsk.genericauth.adapt.rules;

import dev.tsk.auth.autoconfigure.crypto.password.TskPasswordPolicy;
import dev.tsk.auth.core.password.PasswordPolicy;
import dev.tsk.auth.core.password.PasswordViolation;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/**
 * The application's {@link PasswordPolicy}: the library's built-in rules plus one of its own (a password needs a
 * digit). The library asks this bean both in the request validation ({@code @StrongPassword}) and in the
 * registration service, so the rule applies to sign-up, password change and reset alike.
 */
@Component
public class AdaptPasswordPolicy implements PasswordPolicy, AdaptCounted {

    /** The code a client receives when the application's own rule refuses a password. */
    public static final String NEEDS_DIGIT = "ADAPT_PASSWORD_NEEDS_DIGIT";
    public static final String NEEDS_DIGIT_MESSAGE = "Add at least one digit to the password (adapt rule)";

    private final PasswordPolicy builtIn = TskPasswordPolicy.defaults();
    private final AdaptCalls calls = new AdaptCalls();

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public List<PasswordViolation> check(String password, Collection<String> identity) {
        calls.hit("check");
        List<PasswordViolation> violations = new ArrayList<>(builtIn.check(password, identity));
        if (password != null && password.chars().noneMatch(Character::isDigit)) {
            violations.add(new PasswordViolation(NEEDS_DIGIT, NEEDS_DIGIT_MESSAGE));
        }
        return violations;
    }
}
