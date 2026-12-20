# TSK Generic Auth

A small but complete application built **on top of** tsk-auth, as an outside developer would build it. It exists to
show how the library is used and to prove, with automated tests, that what the [guide](../docs/guide/README.md) says
is true.

```
browser ──► gateway :8090 ──► auth service :8080     /v1/auth/**  login, sign-up, sessions, accounts, admin
  (UI :4200 proxies to it)└─► agent service :8081    /api/**      the application's own data and rules
                                     both use ──►  PostgreSQL
```

| Part | Folder | What it shows |
|---|---|---|
| Auth service | [`backend`](backend) | The starter, every login method and second factor, **a custom user class** (`TskGenericUser extends JpaBaseUser`), your own Flyway migration, a dev outbox for SMS and email, and every optional library module plugged in as an [extension](#extensions-every-module-plugged-in) |
| Agent service | [`agent-service`](agent-service) | A service **behind the gateway**: identity from headers (`auth-downstream`), `@Authorize`, `@AuthResource`, roles, relationships, sharing |
| Gateway | [`gateway`](gateway) | Token validation, public and protected routes, forged-header protection |
| UI | [`frontend`](frontend) | An Angular console that exercises every endpoint and shows each request and response |
| Tests | [`it`](it) | Black-box tests: real jars, real PostgreSQL, real HTTP |
| Docker | [`docker`](docker) | One command to run everything |

## Extensions: every module plugged in

Each optional library module is wired in its own package under
[`backend/.../extension`](backend/src/main/java/dev/tsk/genericauth/extension), behind an interface where the app
adds behaviour, and switched by configuration. Nothing beyond PostgreSQL is needed unless you switch it on.

| Module | Default | Switched by | What the app adds |
|---|---|---|---|
| `auth-provider-m2m` | **on** | `tsk.auth.providers.m2m.*` | API keys (`X-API-Key` or `Bearer tsk_ak_...`) and OAuth clients with the client-credentials grant (`/oauth/token`). The workspace endpoints (`/app/**`) accept keys; the gateway routes key calls straight to them |
| `auth-notifications` | **on** | `tsk.auth.notifications.enabled` | Account events become in-app notifications in PostgreSQL, with email preferences and a one-click opt-out link |
| `auth-audit` | **on** | `tsk.auth.audit.*` | The audit trail, the admin audit API and each person's account activity |
| `auth-cache` + Redis | off | profile **`redis`** | Rate limits, the 5-per-address lockout counter, sign-in state, refresh-token reuse detection, the username filter, caches and the email outbox all move to Redis, so several auth service instances share them |
| `auth-kafka-producer` | off | profile **`kafka`** | Every auth event is also published to the Kafka topic `auth-events` (`KAFKA_TOPIC`); notifications keep working because both go through one fan-out (`TskEventFanOut`) |
| `auth-subscription` | off | profile **`subscription`** | Plans in the database, managed with `/admin/subscriptions/plans` (for example `free`: 5 sessions, 2 API keys; `pro`: unlimited), picked by the user's `plan` field |

Profiles combine: `SPRING_PROFILES_ACTIVE=redis,kafka`. Without a profile the Redis and Kafka auto-configurations
are excluded (`generic-auth.autoconfig.*` in `application.yml`), so nothing tries to connect to them.

| Variable | Used by | Default |
|---|---|---|
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | `redis` | `localhost`, `6379`, none |
| `KAFKA_BOOTSTRAP_SERVERS`, `KAFKA_TOPIC` | `kafka` | `localhost:9092`, `auth-events` |
| `TRUST_PROXY` | always | `true`: the client address comes from `X-Forwarded-For` when the request reaches the service from a private address (the gateway) |

The app adds one piece of wiring of its own: an event fan-out (`TskEventFanOut`), so each auth event reaches both
Kafka and notifications. Earlier workarounds were removed once the library
was fixed.

## Run the tests

You need JDK 21, Maven 3.9 and Docker.

```bash
# 1. Install the library into your local Maven repository (from the repository root)
mvn clean install -DskipTests

# 2. Build the three services
mvn -f tsk-generic-auth/backend/pom.xml       clean package -DskipTests
mvn -f tsk-generic-auth/agent-service/pom.xml clean package -DskipTests
mvn -f tsk-generic-auth/gateway/pom.xml       clean package -DskipTests

# 3. Run the suite (starts PostgreSQL in Docker and the three jars, then stops them)
mvn -f tsk-generic-auth/it/pom.xml verify
```

Service logs of a test run are in `tsk-generic-auth/it/target/it-logs/`. Options, all read by
[`Stack`](it/src/test/java/dev/tsk/genericauth/it/Stack.java):

| Variable | Effect |
|---|---|
| `TSK_GA_IT_PROFILES` | Spring profiles of the auth service, for example `redis` (then set `REDIS_HOST`) |
| `TSK_GA_IT_JDBC_URL` | Use this PostgreSQL instead of starting one in Docker; the database must be empty and owned by user `generic`, password `generic` |
| `-Dit.test=LockoutIT` | Run one class |

Each test client sends its own address from `198.18.0.0/15` in `X-Forwarded-For`, which the gateway passes on, so
the per-address sign-in limits apply per test as they would per person. The suite passes with no profile and with
`redis`. With `subscription` a free plan limited to 5 sessions stops the platform owner after five sign-ins, which
is the plan working, so that profile is not part of the suite.

CI runs all of this in [`.github/workflows/generic-auth.yml`](../.github/workflows/generic-auth.yml): the suite with
no profile and with `redis`, the adaptability modules against real PostgreSQL, MongoDB and Redis, the frontend build
and unit tests, and a check that no `.java` or `.ts` file has more than 300 lines.

## Run the whole thing

```bash
cd tsk-generic-auth/docker
cp .env.example .env          # then fill in TSK_MASTER_SECRET and OWNER_PASSWORD
docker compose up --build

# with extensions: Redis and Kafka start as extra containers and the same names switch the auth service's profiles
COMPOSE_PROFILES=redis,kafka docker compose up --build
```

Open <http://localhost:4200>. Sign in as the platform owner with `OWNER_EMAIL` and `OWNER_PASSWORD`, or sign up.
Only the UI (4200) and the gateway (8090) are published; the two services are reachable only through the gateway on
purpose (see [Gateway](../docs/guide/06-gateway.md)).

Without Docker for the services, start PostgreSQL yourself and run the jars in this order: auth service, agent
service, gateway (the auth service creates the auth tables the agent service also uses).

```bash
export TSK_MASTER_SECRET=$(openssl rand -base64 32)   # keep the same value while the database lives
export OWNER_PASSWORD='choose-a-long-password'
java -jar backend/target/*.jar          # :8080
java -jar agent-service/target/*.jar    # :8081
java -jar gateway/target/*.jar          # :8090
```

Run `java` from a folder without an `application.properties`, or Spring Boot will load it.

To host the UI and the API separately (the UI is a static site that reads its API address at startup), see
[DEPLOY.md](DEPLOY.md): the environment variables per service, what changes for split domains, and a go-live checklist.

The **Code quality** page shows the library's latest SonarQube and JaCoCo scan per module, once the scan workflow's
`library-quality.json` is put in `frontend/public/assets/quality/`.

## Where to look when you build your own

| You want to learn | Read |
|---|---|
| How to extend the user with your own fields | [`TskGenericUser`](backend/src/main/java/dev/tsk/genericauth/user/TskGenericUser.java), [`V1__generic_users.sql`](backend/src/main/resources/db/generic/migration/V1__generic_users.sql), [`TskGenericFlywayConfig`](backend/src/main/java/dev/tsk/genericauth/user/TskGenericFlywayConfig.java) |
| How to protect your own data per user and share it | [`AgentController`](agent-service/src/main/java/dev/tsk/genericauth/agent/AgentController.java), [`AgentService`](agent-service/src/main/java/dev/tsk/genericauth/agent/AgentService.java) |
| How to define roles and permissions, and create roles at runtime | [`AgentRoles`](agent-service/src/main/java/dev/tsk/genericauth/agent/AgentRoles.java), then the admin API in `AuthorizationIT.Z8` |
| How to secure a service behind a gateway | [`SecurityConfig`](agent-service/src/main/java/dev/tsk/genericauth/agent/config/SecurityConfig.java), [`ApiExceptionAdvice`](agent-service/src/main/java/dev/tsk/genericauth/agent/config/ApiExceptionAdvice.java), [`gateway/application.yml`](gateway/src/main/resources/application.yml) |
| How to plug in SMS and email delivery | [`dev/`](backend/src/main/java/dev/tsk/genericauth/dev) |
| How to plug in an optional module | [`extension/`](backend/src/main/java/dev/tsk/genericauth/extension), `application-redis.yml`, `application-kafka.yml`, `application-subscription.yml` |
| How to let API keys reach your own endpoints | [`WorkspaceSecurityConfig`](backend/src/main/java/dev/tsk/genericauth/workspace/WorkspaceSecurityConfig.java) and the `api-key` routes in [`gateway/application.yml`](gateway/src/main/resources/application.yml) |
| What is configured and why | [`backend/application.yml`](backend/src/main/resources/application.yml) |

The guide chapter [TSK Generic Auth, step by step](../docs/guide/09-generic-auth-walkthrough.md) ties every feature to the file
that implements it and the test that proves it.

## What the tests cover

| Test class | Proves |
|---|---|
| `AuthFlowIT` | Sign-up, login, tokens and cookies, refresh and the CSRF header, logout, sessions, lockout after 5 failures, identical answers for unknown users, password change |
| `CustomUserIT` | Your own typed fields at sign-up, in the profile and in PATCH; validation; the `@Sensitive` and read-only behaviours |
| `MfaIT` | TOTP (including replay protection), backup codes, SMS, step-up, WebAuthn enrollment start |
| `AuthorizationIT` | Owner, other user, anonymous; owner-only sharing; list filtering; global permissions; roles created at runtime and revoked |
| `GatewayIT` | Token checks, public routes, forged headers, direct access to the agent service, JWKS |
| `EmailIT` | Email verification (link and code) and password recovery |
| `LockoutIT` | 5 failures from one address time that address out for 15 minutes; 10 in an hour lock the account everywhere until an emailed 6-digit code is entered; the unlock request never reveals whether an account exists; a password reset or an admin also unlocks |
| `PasswordPolicyIT` | Short, simple and common passwords are refused at sign-up, change and reset; a refused reset leaves the link usable; an invited person cannot use a password built from their email |
| `MachineLoginIT` | API keys: shown once, listed without the secret, limited to their scopes, own account only, refused by key management and the admin API, dead once revoked. OAuth clients: registered by an admin only, a client-credentials token that works at the gateway with the `CLIENT` role, wrong secret and unknown scope refused, nothing after deletion |
| `NotificationIT` | Account events become notifications; mark one or all read; nobody touches another's; email preferences raised and reset, critical mail always sent; the opt-out link works without signing in |
| `InvitationIT` | An admin invites; the invitee needs both the link and the emailed code; a weak password or wrong code opens nothing; plain users cannot invite and a taken email is refused |
| `EmailTemplateIT` | Only the owner reaches the email wording editor; every message is listed and can be previewed with sample data |
| `PasskeyLoginIT` | A passkey login starts with a challenge and no identifier; an assertion from an unknown key is refused like a wrong password |
| `AccountActivityIT` | A person sees their own activity and nobody else's, with their own address; what an admin did shows as "someone else" without address or device; API keys and malformed dates are refused |
| `AuditTrailIT` | Sign-ups, logins and failures are audited; reading the trail needs the audit permission and is itself audited; who, when, what, from and to; filters by actor and subject; auditing adds no database write to the request; retention off by default with a warning |
| `AuditAccessIT` | Equal-rank users cannot delete, suspend or deny each other and refusals are audited; the owner is untouchable through the API; an auditor reads and exports but changes nothing; an admin reads but cannot export |
| `AuditHistoryIT` | What a person could do at a past moment follows the grants and revocations |

Tests named `GAP_...` document behaviour the library does **not** provide (today: no sign-up rate limit). They pass
today and will tell you if that changes.

## What these tests cannot prove

Social login callbacks (needs a real identity provider), WebAuthn with a real security key or passkey (only the start
of enrollment and of a passkey login), real SMS or email delivery, the Kafka profile (no broker in the suite) and
several auth service instances sharing Redis. MongoDB is covered by the `adapt-mongo` module, not here.

## Rules the app follows

No secrets in the repository (everything comes from the environment), PostgreSQL only, and the dev outbox
(`generic-auth.dev-outbox.enabled`) is for demos: it publishes one-time codes over an open endpoint and must never be
switched on in a real deployment.
