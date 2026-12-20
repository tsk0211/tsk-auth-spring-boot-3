# 9. TSK Generic Auth, step by step

[`tsk-generic-auth/`](../../tsk-generic-auth/README.md) (TSK Generic Auth) is a small application built **on top of** tsk-auth, the way an outside developer
would build one. Every claim in this guide that matters is checked there by an automated test that starts PostgreSQL,
launches the real services and calls them over HTTP. This chapter is the map: what each part is for, which file shows
it, and which test proves it.

```
browser ──► gateway :8090 ──► auth service :8080      the library's endpoints + your custom user
                          └─► agent service :8081     your own data, protected by @Authorize
                                    both use ──►  PostgreSQL
```

## How to read it

1. Run it (see [`tsk-generic-auth/README.md`](../../tsk-generic-auth/README.md)): three commands to build, one to run the tests.
2. Open the file named in the table, read its comments (they explain *why*, not just *what*), then the test.
3. Copy the pattern into your own application and change the names.

## Feature map

### Sign-up, login and sessions
| What | Where it lives | Proven by |
|---|---|---|
| Sign-up, login, tokens, three cookies | the library; configured in [`backend/application.yml`](../../tsk-generic-auth/backend/src/main/resources/application.yml) | `AuthFlowIT.A1`, `A2` |
| Refresh needs the CSRF header | the library | `AuthFlowIT.A3` |
| Logout, sessions list, end all but current | the library | `AuthFlowIT.A4`, `A7` |
| Wrong password and unknown user look the same; lockout after 5 failures | the library | `AuthFlowIT.A5`, `A6` |
| 5 failures from one address time that address out for 15 minutes, other addresses unaffected | `tsk.auth.session.lockout-*` | `LockoutIT.L1` |
| 10 failures in an hour lock the account everywhere; an emailed 6-digit code unlocks it once | `TskAccountLock`, `POST /v1/auth/account-unlocks` and `/confirmations` | `LockoutIT.L2`, `L3` |
| A password reset or an admin (`PUT /v1/auth/admin/users/{id}/status`) also unlocks | the library | `LockoutIT.L4`, `L5` |
| Short, simple and common passwords refused at sign-up, change and reset | the password policy | `PasswordPolicyIT.P1`-`P3` |
| A password built from the person's email is refused (only when accepting an invitation) | the password policy | `PasswordPolicyIT.P4` |
| A person's own account activity, with addresses only for what they did themselves | `GET /v1/auth/accounts/{id}/activity` | `AccountActivityIT.V1`-`V4` |
| Change password | the library | `AuthFlowIT.A10` |
| Enabled login methods | `GET /v1/auth/providers` | `AuthFlowIT.A9` |

### Extending the user (your own fields)
| What | Where it lives | Proven by |
|---|---|---|
| A user class with typed fields | [`TskGenericUser`](../../tsk-generic-auth/backend/src/main/java/dev/tsk/genericauth/user/TskGenericUser.java) | `CustomUserIT.U1` |
| The table | [`V1__generic_users.sql`](../../tsk-generic-auth/backend/src/main/resources/db/generic/migration/V1__generic_users.sql) | `CustomUserIT.U1` |
| Running your migration beside the library's | [`TskGenericFlywayConfig`](../../tsk-generic-auth/backend/src/main/java/dev/tsk/genericauth/user/TskGenericFlywayConfig.java) | the app starting at all |
| Making Spring find your entity | [`TskGenericAuthApplication`](../../tsk-generic-auth/backend/src/main/java/dev/tsk/genericauth/TskGenericAuthApplication.java) | `CustomUserIT` (the fields exist only if it is found) |
| Validation, nothing saved on error | `@NotBlank`, `@Size` ... on the fields | `CustomUserIT.U2` |
| `@Sensitive` and read-only fields | `TskGenericUser`, `read-only-fields` in `application.yml` | `CustomUserIT.U3`, `U5` |
| PATCH changes only what is sent; `null` clears | the library | `CustomUserIT.U4` |
| Users created without sign-up (the owner) | `jakarta.persistence.validation.mode: none` | `CustomUserIT.U6` |

### Second factors
| What | Where it lives | Proven by |
|---|---|---|
| TOTP, replay protection, backup codes | `auth-provider-totp` | `MfaIT.M1`, `M2`, `M3`, `M6` |
| Removing a factor needs a step-up code | the library | `MfaIT.M4` |
| SMS delivery through your own sender | [`CapturingSmsSender`](../../tsk-generic-auth/backend/src/main/java/dev/tsk/genericauth/dev/CapturingSmsSender.java) | `MfaIT.M5` |
| WebAuthn (security keys, passkeys) | `auth-provider-webauthn`, `rp-id` and `origins` in `application.yml` | `MfaIT.M7` (start of enrollment only) |
| Passkey login without a username (`POST /v1/auth/sessions/passkeys`) | `webauthn.passkey-login.enabled` | `PasskeyLoginIT.W1`, `W2` (start, and an unknown key refused) |

### Roles, permissions and sharing
| What | Where it lives | Proven by |
|---|---|---|
| Declaring a resource | [`Agent`](../../tsk-generic-auth/agent-service/src/main/java/dev/tsk/genericauth/agent/Agent.java) (`@AuthResource`) | `AuthorizationIT.Z1` |
| Seeding roles and permissions | [`AgentRoles`](../../tsk-generic-auth/agent-service/src/main/java/dev/tsk/genericauth/agent/AgentRoles.java) | `AuthorizationIT.Z8` (the admin API sees them) |
| Guarding endpoints | [`AgentController`](../../tsk-generic-auth/agent-service/src/main/java/dev/tsk/genericauth/agent/AgentController.java) (`@Authorize`) | `AuthorizationIT.Z1`, `Z2` |
| Granting the creator ownership | [`AgentService.create`](../../tsk-generic-auth/agent-service/src/main/java/dev/tsk/genericauth/agent/AgentService.java) | `AuthorizationIT.Z1` |
| Owner-only sharing; viewer vs editor; revoke | `AgentService.share`, `unshare` | `AuthorizationIT.Z3`, `Z4` |
| Lists filtered per caller | `AgentService.listVisibleTo` | `AuthorizationIT.Z5`, `Z7` |
| A global permission | `@Authorize("system:config")` in [`PlatformController`](../../tsk-generic-auth/agent-service/src/main/java/dev/tsk/genericauth/agent/PlatformController.java) | `AuthorizationIT.Z6` |
| **Creating a role at runtime and granting it** | the admin API, see [chapter 5](05-authorization.md#managing-roles-and-grants-at-runtime-step-by-step) | `AuthorizationIT.Z8`, `Z9` |
| The structured `403` body | [`ApiExceptionAdvice`](../../tsk-generic-auth/agent-service/src/main/java/dev/tsk/genericauth/agent/config/ApiExceptionAdvice.java) | `AuthorizationIT.Z1` |

### The gateway and the service behind it
| What | Where it lives | Proven by |
|---|---|---|
| Token validation, public and protected routes | [`gateway/application.yml`](../../tsk-generic-auth/gateway/src/main/resources/application.yml) | `GatewayIT.G2`, `G3` |
| Forged identity headers are ignored | the `TskAuthJwt` filter | `GatewayIT.G4` |
| The service trusts the gateway, so it must not be exposed | [`SecurityConfig`](../../tsk-generic-auth/agent-service/src/main/java/dev/tsk/genericauth/agent/config/SecurityConfig.java) | `GatewayIT.G5` |
| Public signing keys | `/.well-known/jwks.json` | `GatewayIT.G6` |

### Email
| What | Where it lives | Proven by |
|---|---|---|
| Verification by link, and by code in the same browser | `auth-mailer`; transport in [`CapturingEmailSender`](../../tsk-generic-auth/backend/src/main/java/dev/tsk/genericauth/dev/CapturingEmailSender.java) | `EmailIT.R1`, `R2` |
| Password recovery, single use, ends old sessions | `auth-mailer` | `EmailIT.R3`, `R4` |
| Invitations: link plus emailed code, then a password | `POST /v1/auth/admin/invitations`, [`TskMailEndpointsConfig`](../../tsk-generic-auth/backend/src/main/java/dev/tsk/genericauth/extension/mail/TskMailEndpointsConfig.java) | `InvitationIT.I1`-`I3` |
| The owner's email wording editor: list, preview with sample data | `/v1/auth/admin/email/templates` (same config) | `EmailTemplateIT.T1`, `T2` |

### Machine logins (`auth-provider-m2m`)
| What | Where it lives | Proven by |
|---|---|---|
| API keys: created once, listed without secret, revoked | `/v1/auth/api-keys` | `MachineLoginIT.K1` |
| A key is limited to its scopes, cannot manage keys or reach `/admin` | `@Authorize` scopes; [`WorkspaceSecurityConfig`](../../tsk-generic-auth/backend/src/main/java/dev/tsk/genericauth/workspace/WorkspaceSecurityConfig.java) adds the key filter to the app's own chain | `MachineLoginIT.K2`, `K3` |
| Key calls through the gateway | the `app-workspaces-api-key` routes in [`gateway/application.yml`](../../tsk-generic-auth/gateway/src/main/resources/application.yml) | `MachineLoginIT.K1` |
| OAuth clients and the client-credentials grant | `POST /v1/auth/admin/clients`, `POST /oauth/token` | `MachineLoginIT.C1`-`C3` |

### Notifications (`auth-notifications`)
| What | Where it lives | Proven by |
|---|---|---|
| Account events become notifications; read one or all | [`TskEventFanOut`](../../tsk-generic-auth/backend/src/main/java/dev/tsk/genericauth/extension/events/TskEventFanOut.java), `/v1/auth/notifications` | `NotificationIT.N1`, `N2` |
| Email preferences; critical mail always sent | `/v1/auth/notifications/preferences` | `NotificationIT.N3` |
| One-click opt-out from an email | `POST /v1/auth/notifications/optouts` | `NotificationIT.N4` |

### Audit
| What | Where it lives | Proven by |
|---|---|---|
| The trail, who may read it, filters, cost per request, retention | `auth-audit` | `AuditTrailIT.Y1`, `Y2`, `Y5`, `Y6`, `Y12`, `Y13` |
| Peers cannot act on each other; the owner is untouchable; auditor vs admin | the library's admin rules | `AuditAccessIT.Y3`, `Y4`, `Y7`-`Y9` |
| What someone could do at a past moment | the grant history | `AuditHistoryIT.Y10` |

### Profiles: Redis, Kafka, subscriptions
| Profile | What it switches | Proven by |
|---|---|---|
| none | PostgreSQL only: rate limits and lockout counters in memory, sign-in state in the database ([`TskLocalProtectionConfig`](../../tsk-generic-auth/backend/src/main/java/dev/tsk/genericauth/extension/protection/TskLocalProtectionConfig.java)) | the whole suite |
| `redis` | rate limits, the lockout counter, sign-in state, refresh reuse detection, the username filter, caches (`auth-cache`) and the email outbox in Redis ([`application-redis.yml`](../../tsk-generic-auth/backend/src/main/resources/application-redis.yml)) | the whole suite again with `TSK_GA_IT_PROFILES=redis` (CI) |
| `kafka` | every auth event also goes to the `auth-events` topic | not tested (no broker in the suite) |
| `subscription` | plans from the database (managed with the plan admin API), picked by the user's `plan` field ([`extension/subscription`](../../tsk-generic-auth/backend/src/main/java/dev/tsk/genericauth/extension/subscription)) | not in the suite: the free plan's 5-session limit stops the owner after five sign-ins |

With Docker Compose the same names start the extra containers: `COMPOSE_PROFILES=redis,kafka docker compose up`.

### Behaviors the library does not provide (documented as tests named `GAP_...`)
- Sign-up is not rate limited (`AuthFlowIT.GAP_sign_up_has_no_rate_limit`).

If the library changes that, its test fails and tells you to update the guide.

### Problems the app found that are now fixed in the library
Each has a real test: a malformed email is a `400` (`AuthFlowIT.A11`); a missing token on a protected library route is a
`401`, not a redirect (`A12`); and the app's services need no `@EntityScan`, no `IdAssigner` bean and no Flyway
ordering workaround (the whole suite starting at all proves it).

## The dev outbox (demo only)

`generic-auth.dev-outbox.enabled=true` registers an `SmsSender` and an `EmailSender` that keep every message in memory and
serve them at `GET /dev/outbox`, so a developer (or a test) can read one-time codes and links without a provider. The
endpoint is open on purpose and **must never be switched on in a real deployment**. It also shows how to plug in your
own SMS or mail transport: register a bean that implements the one-method interface.

