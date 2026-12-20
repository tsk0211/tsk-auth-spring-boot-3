package dev.tsk.genericauth.adapt;

import dev.tsk.auth.core.port.AuthEventPublisher.EventType;
import dev.tsk.genericauth.adapt.crypto.AdaptCookieEncryptor;
import dev.tsk.genericauth.adapt.crypto.AdaptKeyProvider;
import dev.tsk.genericauth.adapt.delivery.AdaptEventLog;
import dev.tsk.genericauth.adapt.plan.AdaptSubscriptionPort;
import dev.tsk.genericauth.adapt.rules.AdaptClientIpResolver;
import dev.tsk.genericauth.adapt.storage.AdaptAttemptTracker;
import dev.tsk.genericauth.adapt.storage.AdaptAuthStateStore;
import dev.tsk.genericauth.adapt.storage.AdaptRateLimiter;
import dev.tsk.genericauth.adapt.storage.AdaptSessionStore;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Password login, refresh and logout over HTTP go through the application's attempt tracker, rate limiter,
 * subscription rules, state and session stores, key provider, cookie encryptor, IP resolver and event publisher.
 */
@AdaptDatabaseTest
class AdaptLoginFlowTest {

    @LocalServerPort
    int port;

    @Autowired AdaptAttemptTracker attempts;
    @Autowired AdaptRateLimiter limiter;
    @Autowired AdaptSubscriptionPort plans;
    @Autowired AdaptAuthStateStore states;
    @Autowired AdaptSessionStore sessions;
    @Autowired AdaptKeyProvider keys;
    @Autowired AdaptCookieEncryptor cookies;
    @Autowired AdaptClientIpResolver ips;
    @Autowired AdaptEventLog events;

    @Test
    void aWrongPasswordIsCountedByTheAppsAttemptTracker() {
        AdaptHttp c = signedUp("wrong");
        long failures = attempts.calls().count("recordFailure");
        long acquired = limiter.calls().count("tryAcquire");

        AdaptHttp.Resp r = c.login(email, "not-the-password-9");

        assertThat(r.status()).as(r.body()).isEqualTo(401);
        assertThat(attempts.calls().count("recordFailure")).isGreaterThan(failures);
        assertThat(limiter.calls().count("tryAcquire")).isGreaterThan(acquired);
    }

    @Test
    void aSuccessfulLoginRunsEveryReplacedPartOnItsWay() {
        AdaptHttp c = signedUp("login");
        Map<AdaptCounted, Long> before = totals(attempts, limiter, states, sessions, keys, cookies, ips);
        long planChecks = plans.calls().count("getForUser") + plans.calls().count("canCreateSession");
        long successes = attempts.calls().count("recordSuccess");

        String loginId = c.startLogin(email, null);
        AdaptHttp.Resp r = c.send("POST", "/v1/auth/sessions/" + loginId + "/factors", Map.of("value", AdaptHttp.PASSWORD),
                Map.of(AdaptClientIpResolver.HEADER, "203.0.113.77"));
        assertThat(r.status()).as(r.body()).isEqualTo(201);
        c.remember(r);

        before.forEach((part, total) -> assertThat(part.calls().total())
                .as("calls to %s", part.getClass().getSimpleName()).isGreaterThan(total));
        assertThat(attempts.calls().count("recordSuccess")).isGreaterThan(successes);
        assertThat(plans.calls().count("getForUser") + plans.calls().count("canCreateSession")).isGreaterThan(planChecks);
        assertThat(events.published(EventType.LOGIN_SUCCESS, c.userId)).isTrue();

        AdaptHttp.Resp list = c.call("GET", "/v1/auth/sessions", null);
        assertThat(list.status()).as(list.body()).isEqualTo(200);
        assertThat(list.body()).as("the address AdaptClientIpResolver read from its header").contains("203.0.113.77");
    }

    @Test
    void refreshAndLogoutUseTheAppsCookieEncryptorAndSessionStore() {
        AdaptHttp c = signedUp("refresh");
        assertThat(c.login(email, AdaptHttp.PASSWORD).status()).isEqualTo(201);
        long decrypts = cookies.calls().count("decrypt");

        AdaptHttp.Resp refreshed = c.refresh();
        assertThat(refreshed.status()).as(refreshed.body()).isEqualTo(200);
        assertThat(cookies.calls().count("decrypt")).as("the refresh cookie was read by AdaptCookieEncryptor")
                .isGreaterThan(decrypts);
        if (refreshed.text("accessToken") != null) c.accessToken = refreshed.text("accessToken");
        assertThat(events.published(EventType.TOKEN_REFRESH, c.userId)).isTrue();

        long sessionCalls = sessions.calls().total();
        AdaptHttp.Resp out = c.call("DELETE", "/v1/auth/sessions/" + c.sessionId, null);
        assertThat(out.status()).as(out.body()).isEqualTo(200);
        assertThat(sessions.calls().total()).isGreaterThan(sessionCalls);
        assertThat(c.refresh().status()).as("the session is gone").isIn(401, 403);
    }

    @Test
    void anAccountOnHoldInTheAppsBillingCannotSignIn() {
        AdaptHttp c = signedUp("held");
        plans.hold(userId, true);
        try {
            AdaptHttp.Resp r = c.login(email, AdaptHttp.PASSWORD);
            assertThat(r.status()).as(r.body()).isNotEqualTo(201).isBetween(400, 499);
        } finally {
            plans.hold(userId, false);
        }
        assertThat(c.login(email, AdaptHttp.PASSWORD).status()).isEqualTo(201);
    }

    private String email;
    private String userId;

    private AdaptHttp signedUp(String prefix) {
        AdaptHttp c = new AdaptHttp(port);
        email = AdaptHttp.uniqueEmail(prefix);
        AdaptHttp.Resp up = c.signUp(email, AdaptHttp.PASSWORD);
        assertThat(up.status()).as(up.body()).isEqualTo(201);
        userId = up.text("userId");
        return c;
    }

    private static Map<AdaptCounted, Long> totals(AdaptCounted... parts) {
        Map<AdaptCounted, Long> map = new java.util.LinkedHashMap<>();
        for (AdaptCounted p : parts) map.put(p, p.calls().total());
        return map;
    }
}
