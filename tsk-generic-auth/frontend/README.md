# TSK Generic Auth Frontend

The Angular UI of TSK Generic Auth: a plain app that uses every feature of the `tsk-auth` library against the running backend services.

## Pages

- Sign in (`/auth/login`): identifier, password or code, MFA step (TOTP, SMS, email, WebAuthn, backup code) and passkey-only login.
- Sign up (`/auth/signup`) with live username checks and the server's password-policy violations.
- Sessions (`/auth/sessions`): cookie details, refresh and sign-out.
- Account (`/account`): profile, credentials, two-step email change, account deletion, activity history and API keys.
- Factors (`/factors`): TOTP, SMS/email codes, WebAuthn, backup codes, step-up codes.
- Recovery (`/recovery`): password reset, email verification and account unlock. Email links land on `/auth/reset-password`, `/auth/verify-email` and `/auth/accept-invitation`.
- Notifications (`/notifications`): list, mark read, email preferences; `/unsubscribe` handles opt-out links.
- Admin (`/admin`): roles, users and relationships, invitations, ABAC policies, audit search/export, signing keys, OAuth clients and the email template editor.
- Limits (`/limits`): the subscription plan limits.
- Code quality (`/quality`): the library's latest SonarQube scan with JaCoCo coverage. It reads `assets/quality/library-quality.json` at runtime and says "No scan loaded yet" until that file is there.
- Settings (`/settings`): theme, automatic token refresh and the API address.

## Architecture

- **Token Storage**: In-memory signals only (`AuthStore`). Tokens are never written to `localStorage` or `sessionStorage`.
- **Runtime API base**: `main.ts` loads `config.json` (`{ "apiBaseUrl": "" }`) before bootstrap, and `apiBaseInterceptor` prefixes gateway paths with it. The Docker image writes that file from `API_BASE_URL` when it starts, so one build runs on any host.
- **Same-Origin Proxying (default)**: with an empty `apiBaseUrl`, paths stay relative and are proxied via `proxy.conf.json` in dev mode (port 4200) and nginx in Docker (`docker/site-proxy.conf.template`, target `GATEWAY_UPSTREAM`). This preserves HttpOnly refresh cookies (`_rf`) and Angular's automated CSRF token handling (`X-XSRF-TOKEN`). Hosting the UI apart from the API is described in [`../DEPLOY.md`](../DEPLOY.md).
- **Single-flight refresh**: HTTP interceptor (`auth.interceptor.ts`) coordinates concurrent 401 retries using an RxJS Subject to prevent multiple refresh calls.
- **Modal & Notification Safety**: Encapsulated via `NotifyService` wrapping SweetAlert2. All server data is strictly HTML-escaped before rendering in alerts.
- **Small services per page**: each page talks to the library through its own API service (`*-api.service.ts`) and is built from small card components; library paths come from `core/api/auth-paths.ts`.
- **Capability Discovery**: `CapabilityService` probes `/v1/auth/providers`, factors, admin metadata, and authorization resources to display enabled/disabled state without hardcoding.

## Running the Application

### Development Server
```bash
cd tsk-generic-auth/frontend
npm install
npm start
```
App runs at `http://localhost:4200` and proxies API requests to `http://localhost:8090`.

### Running Tests
```bash
npm test -- --watch=false --browsers=ChromeHeadless
```

### Production Build
```bash
npm run build
```

### Boundary Verification
```bash
npm run check:boundary
```
