package dev.tsk.genericauth.extension.protection;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.tsk.auth.autoconfigure.AuthProperties;
import dev.tsk.auth.autoconfigure.security.InMemoryAttemptTracker;
import dev.tsk.auth.autoconfigure.security.InMemoryRateLimiter;
import dev.tsk.auth.autoconfigure.store.JdbcAuthStateStore;
import dev.tsk.auth.core.port.AttemptTracker;
import dev.tsk.auth.core.port.AuthStateStore;
import dev.tsk.auth.core.port.RateLimiter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Login protection and login state WITHOUT Redis: the failure counters and rate limits in this instance's memory, the
 * pending-login state in PostgreSQL. Active unless the {@code redis} profile sets {@code generic-auth.redis.enabled=true};
 * then these beans are absent and the library picks its Redis implementations by itself.
 *
 * <p>Why the application declares them: spring-data-redis is on the classpath (for the {@code redis} profile), and the
 * library then registers its Redis versions whenever the CLASS is present, even with no Redis connection configured,
 * so the application would not start. Beans declared here win, because the library's
 * are all {@code @ConditionalOnMissingBean}.
 *
 * <p>Memory is per instance: run one backend instance in this mode, or switch on the {@code redis} profile to share
 * the counters between instances.
 */
@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "generic-auth.redis.enabled", havingValue = "false", matchIfMissing = true)
public class TskLocalProtectionConfig {

    /** Failed sign-ins per address and account: tsk.auth.session.lockout-max-attempts (5) in lockout-duration (15m). */
    @Bean
    AttemptTracker tskLocalAttemptTracker(AuthProperties props) {
        return new InMemoryAttemptTracker(props.getSession().getLockoutMaxAttempts(), props.getSession().getLockoutDuration());
    }

    /** Sign-up, login-start, recovery and unlock-code limits, and the 10-per-hour account failure budget. */
    @Bean
    RateLimiter tskLocalRateLimiter() {
        return new InMemoryRateLimiter();
    }

    /** A login in progress (between "start" and the last factor) lives in the auth_state table, so it survives a restart. */
    @Bean
    AuthStateStore tskJdbcAuthStateStore(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        return new JdbcAuthStateStore(jdbc, objectMapper);
    }
}
