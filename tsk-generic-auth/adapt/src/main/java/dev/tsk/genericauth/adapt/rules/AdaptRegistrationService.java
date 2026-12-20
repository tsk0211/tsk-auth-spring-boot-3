package dev.tsk.genericauth.adapt.rules;

import dev.tsk.auth.autoconfigure.registration.EmailDomainPolicy;
import dev.tsk.auth.autoconfigure.registration.RegistrationService;
import dev.tsk.auth.core.id.IdAssigner;
import dev.tsk.auth.core.model.BaseUser;
import dev.tsk.auth.core.port.AuthEventPublisher;
import dev.tsk.auth.core.port.CredentialStore;
import dev.tsk.auth.core.port.EmailAddressPolicy;
import dev.tsk.auth.core.port.PostRegistrationHook;
import dev.tsk.auth.core.port.UserStore;
import dev.tsk.auth.core.user.UserType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

/**
 * Bridges a gap: the library's password sign-up checks email domains with its own final {@code EmailDomainPolicy}
 * and never asks an {@link EmailAddressPolicy} bean (finding A1 in README.md). This subclass asks the application's
 * policy first and then lets the library do the rest. {@code RegistrationService} is registered by the library only
 * when the application has none, so this is an ordinary bean too.
 */
public class AdaptRegistrationService extends RegistrationService {

    /** What a client is told when the application's policy refuses the address. */
    public static final String REFUSED = "This email address is not accepted here (adapt policy)";

    private final EmailAddressPolicy emailPolicy;

    @SuppressWarnings("java:S107") // the library's own constructor takes these collaborators
    public AdaptRegistrationService(UserStore userStore, CredentialStore credentialStore, IdAssigner ids, UserType userType,
                                    PostRegistrationHook hook, AuthEventPublisher events, boolean allowReservedDomains,
                                    PasswordEncoder encoder, EmailAddressPolicy emailPolicy) {
        super(userStore, credentialStore, ids, userType, hook, events, new EmailDomainPolicy(allowReservedDomains), encoder);
        this.emailPolicy = emailPolicy;
    }

    @Override
    @Transactional
    public BaseUser register(String email, String username, String password, String phone, Map<String, Object> customFields) {
        if (!emailPolicy.permits(email)) {
            throw new InvalidRegistrationException(REFUSED);
        }
        return super.register(email, username, password, phone, customFields);
    }
}
