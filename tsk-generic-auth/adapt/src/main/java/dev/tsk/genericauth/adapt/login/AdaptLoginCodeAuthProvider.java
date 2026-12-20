package dev.tsk.genericauth.adapt.login;

import dev.tsk.auth.core.model.AuthState;
import dev.tsk.auth.core.model.AuthStepResult;
import dev.tsk.auth.core.provider.AuthProvider;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * A login method of the application's own: a one-time code from {@link AdaptLoginCodeBook}. Registering the bean is
 * all it takes; a client starts a login with {@code {"identifier": email, "method": "ADAPT_CODE"}} and submits the
 * code as the factor value. The library still runs its lockout, subscription and session rules around it.
 */
@Component
public class AdaptLoginCodeAuthProvider implements AuthProvider, AdaptCounted {

    public static final String TYPE = "ADAPT_CODE";

    private final AdaptLoginCodeBook codes;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptLoginCodeAuthProvider(AdaptLoginCodeBook codes) {
        this.codes = codes;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public String type() {
        return TYPE;
    }

    @Override
    public boolean supports(String credentialType) {
        return TYPE.equalsIgnoreCase(credentialType);
    }

    @Override
    public AuthStepResult authenticate(AuthState state, Map<String, String> credentials) {
        calls.hit("authenticate");
        if (state == null || state.getUserId() == null) return AuthStepResult.failed("Invalid credentials");
        if (!codes.redeem(state.getUserId(), credentials.get("credential"))) {
            return AuthStepResult.failed("Invalid credentials");
        }
        return AuthStepResult.complete(state.getUserId());
    }
}
