package dev.tsk.genericauth.adapt.storage;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.tsk.auth.adapter.jpa.repository.JpaApiKeyRepository;
import dev.tsk.auth.adapter.jpa.repository.JpaAuthSessionRepository;
import dev.tsk.auth.adapter.jpa.store.JpaApiKeyStore;
import dev.tsk.auth.adapter.jpa.store.JpaSessionStore;
import dev.tsk.auth.autoconfigure.AuthProperties;
import dev.tsk.auth.autoconfigure.security.InMemoryAttemptTracker;
import dev.tsk.auth.autoconfigure.security.InMemoryRateLimiter;
import dev.tsk.auth.autoconfigure.store.JdbcAuthStateStore;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Storage: the application registers one bean per storage port, and the library's own beans for those ports are not
 * created. Each bean here is a counting decorator; the delegate is whatever the application wants to keep its data
 * in. To show that the decorator is not tied to the library, the delegates are built here by hand: the library's JPA
 * and JDBC classes for sessions, logins in progress and API keys, and its in-memory ones for rate limits and lockout.
 */
@Configuration(proxyBeanMethods = false)
public class AdaptStorageConfiguration {

    @Bean
    public AdaptSessionStore adaptSessionStore(JpaAuthSessionRepository repository) {
        return new AdaptSessionStore(new JpaSessionStore(repository));
    }

    @Bean
    public AdaptAuthStateStore adaptAuthStateStore(JdbcTemplate jdbc, ObjectMapper mapper) {
        return new AdaptAuthStateStore(new JdbcAuthStateStore(jdbc, mapper));
    }

    @Bean
    public AdaptRateLimiter adaptRateLimiter() {
        return new AdaptRateLimiter(new InMemoryRateLimiter());
    }

    @Bean
    public AdaptAttemptTracker adaptAttemptTracker(AuthProperties props) {
        return new AdaptAttemptTracker(new InMemoryAttemptTracker(
                props.getSession().getLockoutMaxAttempts(), props.getSession().getLockoutDuration()));
    }

    @Bean
    public AdaptApiKeyStore adaptApiKeyStore(JpaApiKeyRepository repository) {
        return new AdaptApiKeyStore(new JpaApiKeyStore(repository));
    }
}
