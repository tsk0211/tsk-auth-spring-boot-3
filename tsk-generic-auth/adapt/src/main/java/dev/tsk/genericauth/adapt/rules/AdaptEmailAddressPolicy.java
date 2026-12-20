package dev.tsk.genericauth.adapt.rules;

import dev.tsk.auth.core.port.EmailAddressPolicy;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.Set;

/**
 * The application's {@link EmailAddressPolicy}: refuses addresses at domains the application does not accept (here,
 * a sample list of throwaway-mail domains). The library consults this port for social sign-in; for password sign-up
 * see {@link AdaptRegistrationService}. {@code @Primary} because the library also registers its own reserved-domain
 * rule as a bean of this interface, under its concrete class, and does not step aside (finding A1 in README.md).
 */
@Primary
@Component
public class AdaptEmailAddressPolicy implements EmailAddressPolicy, AdaptCounted {

    static final Set<String> REFUSED_DOMAINS = Set.of("throwaway.adapt.test", "mailinator.com");

    private final AdaptCalls calls = new AdaptCalls();

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public boolean permits(String email) {
        calls.hit("permits");
        if (email == null) return false;
        int at = email.lastIndexOf('@');
        String domain = at < 0 ? "" : email.substring(at + 1).trim().toLowerCase(Locale.ROOT);
        return !REFUSED_DOMAINS.contains(domain);
    }
}
