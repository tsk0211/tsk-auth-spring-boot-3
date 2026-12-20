package dev.tsk.genericauth.adapt.authz;

import dev.tsk.auth.core.authz.engine.AuthorizationContext;
import dev.tsk.auth.core.authz.engine.AuthorizationDecision;
import dev.tsk.auth.core.authz.engine.AuthorizationRule;
import dev.tsk.auth.core.authz.engine.PolicyEngine;
import dev.tsk.auth.core.authz.engine.TskPolicyEngine;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;

import java.util.ArrayList;
import java.util.List;

/**
 * The application's {@link PolicyEngine}, which {@code @Authorize} consults. It runs the library's rules (roles,
 * relationships, attribute conditions) and then the application's own, and counts each decision; the library's
 * fail-closed engine does the final check. An application could equally call an external policy service here.
 */
public class AdaptPolicyEngine implements PolicyEngine, AdaptCounted {

    private final PolicyEngine engine;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptPolicyEngine(List<AuthorizationRule> libraryRules, List<AuthorizationRule> appRules) {
        List<AuthorizationRule> chain = new ArrayList<>(libraryRules);
        chain.addAll(appRules);
        this.engine = new TskPolicyEngine(chain);
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public AuthorizationDecision authorize(AuthorizationContext ctx) {
        AuthorizationDecision decision = engine.authorize(ctx);
        calls.hit(decision.allowed() ? "allowed" : "denied");
        return decision;
    }
}
