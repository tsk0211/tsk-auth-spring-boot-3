package dev.tsk.genericauth.adapt.lock;

import dev.tsk.auth.autoconfigure.AuthProperties;
import dev.tsk.auth.autoconfigure.security.lock.TskAccountUnlock;
import dev.tsk.auth.core.lock.AccountLock;
import dev.tsk.auth.core.port.AuthNotificationPort;
import dev.tsk.auth.core.port.AuthStateStore;
import dev.tsk.auth.core.port.RateLimiter;
import dev.tsk.auth.core.port.UserStore;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Registers {@link AdaptAccountUnlock} around the library's unlock logic (built with the application's stores). */
@Configuration(proxyBeanMethods = false)
public class AdaptLockConfiguration {

    @Bean
    public AdaptAccountUnlock adaptAccountUnlock(UserStore users, AccountLock lock, AuthStateStore states, RateLimiter limiter,
                                                 ObjectProvider<AuthNotificationPort> notifier, AuthProperties props) {
        return new AdaptAccountUnlock(new TskAccountUnlock(users, lock, states, limiter, notifier.getIfAvailable(),
                props.getSession().getAccountLock()));
    }
}
