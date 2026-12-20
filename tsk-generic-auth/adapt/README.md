# TSK Generic Auth: adapt

A small Spring Boot application that uses tsk-auth and replaces the library's parts with its own classes. Each
replacement is an ordinary Spring bean: the library declares its own with `@ConditionalOnMissingBean` and steps aside.
Nothing in the library was changed. The point is to show that a child project can implement or extend any piece,
and to find the places where it cannot yet do that cleanly.

Most replacements here are small decorators that count calls and then delegate to the library's implementation, so
the tests can prove the application's class really ran. A real application would put its own code there
(DynamoDB sessions, a KMS key provider, an SQS publisher, and so on).

## What is replaced

Tests: `Ctx` is `AdaptSwapContextTest` (the bean injected for the interface is the app's class and the library's own
class is not registered). The other names are HTTP tests against the running server.

| Interface | Application class | Proven by |
|---|---|---|
| `SessionStore` | `storage/AdaptSessionStore` (wraps `JpaSessionStore`) | Ctx, `AdaptLoginFlowTest` |
| `AuthStateStore` | `storage/AdaptAuthStateStore` (wraps `JdbcAuthStateStore`) | Ctx, `AdaptLoginFlowTest` |
| `RateLimiter` | `storage/AdaptRateLimiter` | Ctx, `AdaptLoginFlowTest` |
| `AttemptTracker` | `storage/AdaptAttemptTracker` | Ctx, `AdaptLoginFlowTest` |
| `ApiKeyStore` | `storage/AdaptApiKeyStore` (wraps `JpaApiKeyStore`) | Ctx, `AdaptEndpointsTest` |
| `PasswordPolicy` | `rules/AdaptPasswordPolicy` (library rules plus "needs a digit") | Ctx, `AdaptSignUpFlowTest` |
| `EmailAddressPolicy` | `rules/AdaptEmailAddressPolicy`, applied by `rules/AdaptRegistrationService` | Ctx, `AdaptSignUpFlowTest` (see A1) |
| `PostRegistrationHook` | `rules/AdaptPostRegistrationHook` | Ctx, `AdaptSignUpFlowTest` |
| `ClientIpResolver` | `rules/AdaptClientIpResolver` | Ctx, `AdaptLoginFlowTest` (see A3) |
| `IdGenerator` (used by `IdAssigner`) | `rules/AdaptIdGenerator` | Ctx, `AdaptSignUpFlowTest` |
| `SmsSender` | `delivery/AdaptSmsSender` | Ctx, `AdaptSecondFactorFlowTest` |
| `EmailSender` (tsk-email) | `delivery/AdaptEmailSender` | Ctx, `AdaptSignUpFlowTest` |
| `NotificationPort` | `delivery/AdaptNotificationStore` | Ctx, `AdaptEndpointsTest` |
| `AuthEventPublisher` (stands in for Kafka) | `delivery/AdaptEventPublisher` | Ctx, `AdaptSignUpFlowTest`, `AdaptLoginFlowTest` |
| `KeyProvider` | `crypto/AdaptKeyProvider` | Ctx, `AdaptLoginFlowTest` (see A4) |
| `CookieEncryptor` | `crypto/AdaptCookieEncryptor` | Ctx, `AdaptLoginFlowTest` |
| `TotpSecretEncryptor` | `crypto/AdaptTotpSecretEncryptor` | Ctx, `AdaptSecondFactorFlowTest` |
| `SubscriptionPort` | `plan/AdaptSubscriptionPort` | Ctx, `AdaptLoginFlowTest`, `AdaptEndpointsTest` |
| `AccountUnlock` | `lock/AdaptAccountUnlock` | Ctx, `AdaptEndpointsTest` |
| `AuthProvider` (a new login method) | `login/AdaptLoginCodeAuthProvider` | Ctx, `AdaptSecondFactorFlowTest` |
| `MfaProvider` (a new second factor) | `login/AdaptPassphraseMfaProvider` | Ctx, `AdaptSecondFactorFlowTest` |
| `PolicyEngine` | `authz/AdaptPolicyEngine` (+ `AdaptReportReaderRule`) | Ctx, `AdaptEndpointsTest` (see A5) |
| `ResourceProvider` | `authz/AdaptReportProvider` | Ctx, `AdaptEndpointsTest` (see A8) |
| `AuditArchiveSink` | `audit/AdaptAuditArchiveSink` | Ctx only (used only when audit retention is on) |
| `ProvidersApi` (`GET /v1/auth/providers`) | `web/AdaptProvidersController` | Ctx, `AdaptEndpointsTest` |

`AdaptStartupTest` checks that the application starts with all of these and no duplicate-bean errors.

The Kafka publisher (`auth-kafka-producer`) is on the classpath and switched on (`tsk.auth.kafka.enabled=true`); it
steps aside for `AdaptEventPublisher`, and nothing talks to a broker. The library still wraps the application's
publisher with its audit trail and mail alerts, and the post-registration hook with email verification. That is by
design, and it is why the tests read `AdaptEventLog` and `AdaptWelcomeList` instead of the wrapped beans.

## Findings

- **A1. EmailAddressPolicy is not used by password sign-up.** `RegistrationService` builds its own final
  `EmailDomainPolicy`, and the library registers that class as a bean under its concrete type, so it never steps aside.
  An application `EmailAddressPolicy` therefore needs `@Primary`, and only social sign-in consults it. Workaround:
  `AdaptRegistrationService` extends `RegistrationService` and checks the policy first (the library's
  `RegistrationService` bean backs off). The email-change endpoint still uses the library's rule.
- **A2. LoginPolicy cannot be replaced for password or code logins.** `AuthOrchestrator` implements `LoginPolicy` itself
  and applies its internal rules; a `LoginPolicy` bean is read only by the OAuth2 success handler, where it would be a
  second bean of that type. Not registered here; sign-in rules are shown through `SubscriptionPort` instead.
- **A3. ClientIpResolver:** the controllers inject the concrete `ClientIpExtractor`, so a replacement must extend it.
- **A4. KeyProvider:** the cookie encryptor and the JWKS endpoint need the concrete `KeyGenerationService`, so a
  replacement must extend it. A provider that keeps keys only in a KMS cannot be plugged in as is.
- **A5. AuthorizationRule beans are ignored.** The default engine takes its rules from the one bean named
  `tskAuthorizationRules`, so a rule declared as its own bean is never consulted (checked on Spring 6.2). Adding a rule
  means replacing `PolicyEngine`. A rule that grants must also run after the library's attribute rule, which refuses a
  grant that no relationship explains.
- **A6. auth-notifications with auth-adapter-jpa did not start.** Fixed in the library (Dec 2026): the notifications
  module now joins Spring Boot's repository scan, so the workaround was removed.
- **A7. Two library modules shipped migration version 17.** Fixed in the library (Dec 2026): the JPA adapter's script
  is now `V21`, so the application's own `tskAuthFlyway` bean was removed.
- **A8. The resource discovery endpoint is never registered.** `AuthAdminConfiguration` declares it
  `@ConditionalOnBean(ResourceRegistry, ResourceProviderRegistry)`, but those beans come from
  `AuthSpringAutoConfiguration`, which runs later, so the condition never matches (confirmed in the condition report).
  Workaround: `authz/AdaptResourceDiscoveryConfiguration` registers the library's controller itself.

Notes: a custom `AuthNotificationPort` would also need `@Primary` (the mailer registers two), so `NotificationPort` was
replaced instead. `AuditArchiveSink` is consulted only with `tsk.auth.audit.retention.enabled=true`, which also needs
archive keys, so it is proven at context level only. `tsk.email.provider` must not be `NONE`, or the mail features
switch off whatever sender is registered.

## Running

Tests need PostgreSQL and are skipped without it:

```
TSK_GA_PG_URL=jdbc:postgresql://localhost:5432/tsk_ga TSK_GA_PG_USER=... TSK_GA_PG_PASSWORD=... \
  mvn -f tsk-generic-auth/adapt/pom.xml test
```

The application uses its own schema, `tsk_adapt`, created on first connection. If `TSK_GA_PG_URL` is set and the
database cannot be reached, the tests fail. To run the application itself, also set `TSK_MASTER_SECRET`
(`openssl rand -base64 32`) and `OWNER_PASSWORD`, then `mvn -f tsk-generic-auth/adapt/pom.xml spring-boot:run`
(port 8090).
