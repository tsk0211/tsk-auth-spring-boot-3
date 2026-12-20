package dev.tsk.genericauth.adapt.rules;

import dev.tsk.auth.autoconfigure.user.UserFieldBinder;
import dev.tsk.auth.core.id.IdAssigner;
import dev.tsk.auth.core.password.PasswordPolicy;
import dev.tsk.auth.core.port.AuthEventPublisher;
import dev.tsk.auth.core.port.CredentialStore;
import dev.tsk.auth.core.port.EmailAddressPolicy;
import dev.tsk.auth.core.port.PostRegistrationHook;
import dev.tsk.auth.core.port.UserStore;
import dev.tsk.auth.core.user.UserType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Registers {@link AdaptRegistrationService} with the same collaborators the library would give its own. */
@Configuration(proxyBeanMethods = false)
public class AdaptRegistrationConfiguration {

    @Bean
    @SuppressWarnings("java:S107")
    public AdaptRegistrationService adaptRegistrationService(UserStore users, CredentialStore credentials, IdAssigner ids,
                                                             UserType userType, PostRegistrationHook hook,
                                                             AuthEventPublisher events, PasswordEncoder encoder,
                                                             EmailAddressPolicy emailPolicy, UserFieldBinder fields,
                                                             PasswordPolicy passwordPolicy,
                                                             @Value("${tsk.auth.registration.allow-reserved-email-domains:false}")
                                                             boolean allowReservedDomains) {
        AdaptRegistrationService service = new AdaptRegistrationService(users, credentials, ids, userType, hook, events,
                allowReservedDomains, encoder, emailPolicy);
        service.setUserFieldBinder(fields);
        service.setPasswordPolicy(passwordPolicy);
        return service;
    }
}
