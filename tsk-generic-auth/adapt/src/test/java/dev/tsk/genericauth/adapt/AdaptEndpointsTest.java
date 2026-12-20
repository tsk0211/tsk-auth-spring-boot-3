package dev.tsk.genericauth.adapt;

import dev.tsk.genericauth.adapt.authz.AdaptPolicyEngine;
import dev.tsk.genericauth.adapt.authz.AdaptReportProvider;
import dev.tsk.genericauth.adapt.authz.AdaptReportReaders;
import dev.tsk.genericauth.adapt.delivery.AdaptNotificationStore;
import dev.tsk.genericauth.adapt.lock.AdaptAccountUnlock;
import dev.tsk.genericauth.adapt.plan.AdaptSubscriptionPort;
import dev.tsk.genericauth.adapt.storage.AdaptApiKeyStore;
import dev.tsk.genericauth.adapt.web.AdaptProvidersController;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/**
 * The endpoints that reach the application's replacements: the replaced providers endpoint, API keys, the
 * notification inbox, account unlock, resource discovery and an endpoint guarded by the application's policy engine.
 */
@AdaptDatabaseTest
class AdaptEndpointsTest {

    @LocalServerPort
    int port;

    @Value("${tsk.auth.bootstrap.owner.email}") String ownerEmail;
    @Value("${tsk.auth.bootstrap.owner.password}") String ownerPassword;

    @Autowired AdaptProvidersController providers;
    @Autowired AdaptApiKeyStore apiKeys;
    @Autowired AdaptSubscriptionPort plans;
    @Autowired AdaptNotificationStore notifications;
    @Autowired AdaptAccountUnlock unlock;
    @Autowired AdaptPolicyEngine engine;
    @Autowired AdaptReportReaders readers;
    @Autowired AdaptReportProvider reports;

    @Test
    void theProvidersEndpointIsAnsweredByTheAppsController() {
        long calls = providers.calls().count("list");
        AdaptHttp.Resp r = new AdaptHttp(port).anonymous("GET", "/v1/auth/providers", null);

        assertThat(r.status()).as(r.body()).isEqualTo(200);
        assertThat(r.text("servedBy")).isEqualTo("adapt");
        assertThat(r.body()).contains("ADAPT_CODE", "ADAPT_PASSPHRASE", "SMS");
        assertThat(providers.calls().count("list")).isGreaterThan(calls);
    }

    @Test
    void apiKeysAreKeptByTheAppsStoreWithinTheAppsPlanLimit() {
        AdaptHttp c = AdaptHttp.newUser(port, "keys");
        long stored = apiKeys.calls().count("create") + apiKeys.calls().count("save");
        long limits = plans.calls().count("maxApiKeys");

        AdaptHttp.Resp r = c.call("POST", "/v1/auth/accounts/" + c.userId + "/apikeys",
                Map.of("name", "adapt key", "scopes", List.of("*")));

        assertThat(r.status()).as(r.body()).isEqualTo(201);
        assertThat(apiKeys.calls().count("create") + apiKeys.calls().count("save")).isGreaterThan(stored);
        assertThat(plans.calls().count("maxApiKeys")).isGreaterThan(limits);
    }

    @Test
    void theNotificationInboxIsReadFromTheAppsStore() {
        AdaptHttp c = AdaptHttp.newUser(port, "inbox");
        long reads = notifications.calls().count("getUserNotifications");

        AdaptHttp.Resp r = c.call("GET", "/v1/auth/notifications", null);

        assertThat(r.status()).as(r.body()).isEqualTo(200);
        assertThat(notifications.calls().count("getUserNotifications")).isGreaterThan(reads);
    }

    @Test
    void anUnlockRequestGoesThroughTheAppsAccountUnlock() {
        AdaptHttp c = AdaptHttp.newUser(port, "unlock");
        String email = c.call("GET", "/v1/auth/accounts/" + c.userId, null).text("email");
        long sent = unlock.calls().count("sendCode");

        AdaptHttp.Resp r = new AdaptHttp(port).anonymous("POST", "/v1/auth/account-unlocks", Map.of("email", email));

        assertThat(r.status()).as(r.body()).isEqualTo(202);
        await().atMost(Duration.ofSeconds(10))
                .untilAsserted(() -> assertThat(unlock.calls().count("sendCode")).isGreaterThan(sent));
    }

    @Test
    void resourceDiscoveryAsksTheAppsResourceProvider() {
        AdaptHttp owner = new AdaptHttp(port);
        assertThat(owner.login(ownerEmail, ownerPassword).status()).isEqualTo(201);
        long searches = reports.calls().count("search");

        AdaptHttp.Resp r = owner.call("GET", "/v1/auth/authorization/resources?type=report&search=sales", null);

        assertThat(r.status()).as(r.body()).isEqualTo(200);
        assertThat(r.body()).contains("rp_sales_q1", "rp_sales_q2").doesNotContain("rp_churn");
        assertThat(reports.calls().count("search")).isGreaterThan(searches);
    }

    @Test
    void theAppsPolicyEngineDecidesWhoReadsReports() {
        AdaptHttp c = AdaptHttp.newUser(port, "reader");
        long denied = engine.calls().count("denied");
        long allowed = engine.calls().count("allowed");

        AdaptHttp.Resp refused = c.call("GET", "/adapt/reports", null);
        assertThat(refused.status()).as(refused.body()).isEqualTo(403);
        assertThat(engine.calls().count("denied")).isGreaterThan(denied);

        readers.allow(c.userId);
        AdaptHttp.Resp ok = c.call("GET", "/adapt/reports", null);
        assertThat(ok.status()).as(ok.body()).isEqualTo(200);
        assertThat(ok.body()).contains("rp_churn");
        assertThat(engine.calls().count("allowed")).isGreaterThan(allowed);
    }
}
