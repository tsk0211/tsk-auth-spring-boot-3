package dev.tsk.genericauth.adapt.rules;

import dev.tsk.auth.core.authz.rebac.PrincipalRef;
import dev.tsk.auth.core.authz.rebac.RelationshipPort;
import dev.tsk.auth.core.authz.rebac.ResourceRef;
import dev.tsk.auth.core.model.BaseUser;
import dev.tsk.auth.core.port.PostRegistrationHook;
import org.springframework.stereotype.Component;


/**
 * The application's {@link PostRegistrationHook}: runs in the sign-up transaction. It does what the library's default
 * does (the USER role for every new account) and puts the new account on {@link AdaptWelcomeList}, standing in for "send a welcome
 * message" or "create the user's workspace".
 */
@Component
public class AdaptPostRegistrationHook implements PostRegistrationHook {

    static final String DEFAULT_ROLE = "USER";

    private final RelationshipPort relationships;
    private final AdaptWelcomeList welcomed;

    public AdaptPostRegistrationHook(RelationshipPort relationships, AdaptWelcomeList welcomed) {
        this.relationships = relationships;
        this.welcomed = welcomed;
    }

    @Override
    public void onRegistered(BaseUser user) {
        relationships.grant(PrincipalRef.user(user.getId()), ResourceRef.global(), DEFAULT_ROLE, "adapt-post-registration-hook");
        welcomed.add(user.getEmail());
    }
}
