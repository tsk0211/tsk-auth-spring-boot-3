package dev.tsk.genericauth.adapt;

import dev.tsk.auth.adapter.jpa.store.JpaApiKeyStore;
import dev.tsk.auth.adapter.jpa.store.JpaSessionStore;
import dev.tsk.auth.audit.archive.AuditArchiveSink;
import dev.tsk.auth.autoconfigure.controller.ProvidersApi;
import dev.tsk.auth.autoconfigure.controller.TskProvidersController;
import dev.tsk.auth.autoconfigure.crypto.AesGcmCookieEncryptor;
import dev.tsk.auth.autoconfigure.crypto.KeyGenerationService;
import dev.tsk.auth.autoconfigure.crypto.MasterSecretTotpEncryptor;
import dev.tsk.auth.autoconfigure.crypto.password.TskPasswordPolicy;
import dev.tsk.auth.autoconfigure.event.NoOpAuthEventPublisher;
import dev.tsk.auth.autoconfigure.registration.RegistrationService;
import dev.tsk.auth.autoconfigure.security.ClientIpExtractor;
import dev.tsk.auth.autoconfigure.security.InMemoryAttemptTracker;
import dev.tsk.auth.autoconfigure.security.InMemoryRateLimiter;
import dev.tsk.auth.autoconfigure.security.lock.TskAccountUnlock;
import dev.tsk.auth.autoconfigure.store.JdbcAuthStateStore;
import dev.tsk.auth.core.authz.engine.TskPolicyEngine;
import dev.tsk.auth.core.authz.resource.ResourceProviderRegistry;
import dev.tsk.auth.core.id.IdAssigner;
import dev.tsk.auth.core.mfa.FactorService;
import dev.tsk.auth.core.authz.engine.PolicyEngine;
import dev.tsk.auth.core.lock.AccountUnlock;
import dev.tsk.auth.core.password.PasswordPolicy;
import dev.tsk.auth.core.port.*;
import dev.tsk.auth.core.provider.AuthProvider;
import dev.tsk.auth.core.provider.MfaProvider;
import dev.tsk.auth.kafka.KafkaAuthEventPublisher;
import dev.tsk.auth.notifications.publisher.DbNotificationEventPublisher;
import dev.tsk.auth.notifications.store.JpaNotificationStore;
import dev.tsk.auth.provider.sms.LoggingSmsSender;
import dev.tsk.auth.spring.UnconfiguredPolicyEngine;
import dev.tsk.auth.subscription.TskSubscriptionService;
import dev.tsk.email.sender.EmailSender;
import dev.tsk.genericauth.adapt.audit.AdaptAuditArchiveSink;
import dev.tsk.genericauth.adapt.authz.AdaptPolicyEngine;
import dev.tsk.genericauth.adapt.authz.AdaptReportProvider;
import dev.tsk.genericauth.adapt.crypto.AdaptCookieEncryptor;
import dev.tsk.genericauth.adapt.crypto.AdaptKeyProvider;
import dev.tsk.genericauth.adapt.crypto.AdaptTotpSecretEncryptor;
import dev.tsk.genericauth.adapt.delivery.AdaptEmailSender;
import dev.tsk.genericauth.adapt.delivery.AdaptEventPublisher;
import dev.tsk.genericauth.adapt.delivery.AdaptNotificationStore;
import dev.tsk.genericauth.adapt.delivery.AdaptSmsSender;
import dev.tsk.genericauth.adapt.lock.AdaptAccountUnlock;
import dev.tsk.genericauth.adapt.login.AdaptLoginCodeAuthProvider;
import dev.tsk.genericauth.adapt.login.AdaptPassphraseMfaProvider;
import dev.tsk.genericauth.adapt.plan.AdaptSubscriptionPort;
import dev.tsk.genericauth.adapt.rules.*;
import dev.tsk.genericauth.adapt.storage.*;
import dev.tsk.genericauth.adapt.web.AdaptProvidersController;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ConfigurableApplicationContext;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * One test per replaced part: the bean the library receives for the interface is the application's class, and the
 * library's own implementation was never registered.
 */
@AdaptDatabaseTest
class AdaptSwapContextTest {

    @Autowired
    ConfigurableApplicationContext context;

    AdaptSwaps swaps;

    @BeforeEach
    void setUp() {
        swaps = new AdaptSwaps(context);
    }

    // ── storage ──
    @Test void sessionStore() { swaps.assertSwapped(SessionStore.class, AdaptSessionStore.class, JpaSessionStore.class); }
    @Test void authStateStore() { swaps.assertSwapped(AuthStateStore.class, AdaptAuthStateStore.class, JdbcAuthStateStore.class); }
    @Test void rateLimiter() { swaps.assertSwapped(RateLimiter.class, AdaptRateLimiter.class, InMemoryRateLimiter.class); }
    @Test void attemptTracker() { swaps.assertSwapped(AttemptTracker.class, AdaptAttemptTracker.class, InMemoryAttemptTracker.class); }
    @Test void apiKeyStore() { swaps.assertSwapped(ApiKeyStore.class, AdaptApiKeyStore.class, JpaApiKeyStore.class); }

    // ── rules ──
    @Test void passwordPolicy() { swaps.assertSwapped(PasswordPolicy.class, AdaptPasswordPolicy.class, TskPasswordPolicy.class); }

    @Test void postRegistrationHook() {
        swaps.assertSwapped(PostRegistrationHook.class, AdaptPostRegistrationHook.class);
        swaps.assertAbsent("defaultPostRegistrationHook");
    }

    @Test void emailAddressPolicyAndTheRegistrationServiceThatAppliesIt() {
        swaps.assertSwapped(EmailAddressPolicy.class, AdaptEmailAddressPolicy.class);
        swaps.assertSwapped(RegistrationService.class, AdaptRegistrationService.class, RegistrationService.class);
    }

    @Test void clientIpResolver() {
        swaps.assertSwapped(ClientIpResolver.class, AdaptClientIpResolver.class, ClientIpExtractor.class);
    }

    @Test void idGenerator() {
        swaps.assertSwapped(IdGenerator.class, AdaptIdGenerator.class);
        swaps.assertAbsent("idGenerator");
        assertThat(context.getBean(IdAssigner.class).generator()).isInstanceOf(AdaptIdGenerator.class);
    }

    // ── delivery ──
    @Test void smsSender() {
        swaps.assertSwapped(SmsSender.class, AdaptSmsSender.class, LoggingSmsSender.class);
        swaps.assertAbsent("tskAuthLoggingSmsSender");
    }

    @Test void emailSender() {
        swaps.assertSwapped(EmailSender.class, AdaptEmailSender.class);
        swaps.assertAbsent("tskEmailSender");
    }

    @Test void notificationPort() {
        swaps.assertSwapped(NotificationPort.class, AdaptNotificationStore.class, JpaNotificationStore.class);
    }

    @Test void eventPublisherStandsInForKafka() {
        swaps.assertSwapped(AuthEventPublisher.class, AdaptEventPublisher.class,
                KafkaAuthEventPublisher.class, NoOpAuthEventPublisher.class, DbNotificationEventPublisher.class);
        swaps.assertAbsent("kafkaAuthEventPublisher");
    }

    // ── crypto ──
    @Test void keyProvider() { swaps.assertSwapped(KeyProvider.class, AdaptKeyProvider.class, KeyGenerationService.class); }
    @Test void cookieEncryptor() { swaps.assertSwapped(CookieEncryptor.class, AdaptCookieEncryptor.class, AesGcmCookieEncryptor.class); }

    @Test void totpSecretEncryptor() {
        swaps.assertSwapped(TotpSecretEncryptor.class, AdaptTotpSecretEncryptor.class, MasterSecretTotpEncryptor.class);
    }

    // ── plans, unlock ──
    @Test void subscriptionPort() {
        swaps.assertSwapped(SubscriptionPort.class, AdaptSubscriptionPort.class, TskSubscriptionService.class);
    }

    @Test void accountUnlock() { swaps.assertSwapped(AccountUnlock.class, AdaptAccountUnlock.class, TskAccountUnlock.class); }

    // ── a login method and a second factor, added beside the library's ──
    @Test void authProviderIsAddedToTheLoginMethods() {
        assertThat(context.getBeansOfType(AuthProvider.class).values())
                .hasAtLeastOneElementOfType(AdaptLoginCodeAuthProvider.class);
    }

    @Test void mfaProviderIsAddedToTheFactorTypes() {
        assertThat(context.getBeansOfType(MfaProvider.class).values())
                .hasAtLeastOneElementOfType(AdaptPassphraseMfaProvider.class);
        assertThat(context.getBean(FactorService.class).supportedTypes())
                .contains(AdaptPassphraseMfaProvider.TYPE, "SMS");
    }

    // ── authorization, audit, HTTP ──
    @Test void policyEngine() {
        swaps.assertSwapped(PolicyEngine.class, AdaptPolicyEngine.class,
                TskPolicyEngine.class, UnconfiguredPolicyEngine.class);
        swaps.assertAbsent("policyEngine");
    }

    @Test void resourceProvider() {
        assertThat(context.getBean(ResourceProviderRegistry.class).byType(AdaptReportProvider.TYPE))
                .get().isInstanceOf(AdaptReportProvider.class);
    }

    @Test void auditArchiveSink() {
        swaps.assertSwapped(AuditArchiveSink.class, AdaptAuditArchiveSink.class);
        assertThat(context.getBean(AuditArchiveSink.class).kind()).isEqualTo("adapt-memory");
    }

    @Test void providersEndpoint() {
        swaps.assertSwapped(ProvidersApi.class, AdaptProvidersController.class, TskProvidersController.class);
    }
}
