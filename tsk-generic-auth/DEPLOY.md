# Deploying TSK Generic Auth

The app ships as two pieces that can live on different hosts:

| Piece | What it is | Image / output |
|---|---|---|
| **UI** | The Angular console, a static site (HTML, JS, CSS). | `frontend/Dockerfile` (nginx), or the files in `frontend/dist/frontend/browser` after `ng build` |
| **Backend** | The gateway (the one public API entry point) plus the backend and agent service behind it, PostgreSQL, and the library base image. | `docker/docker-compose.yml` |

The UI learns where the API is **when it starts**, not when it is built: it loads `config.json` before Angular boots.
One build therefore runs anywhere.

## Two ways to host the UI

**1. Proxy mode (default, simplest).** `API_BASE_URL` is empty. nginx in the UI container serves the files and
forwards the API paths (`/v1`, `/api`, `/app`, `/dev`, `/oauth`, `/oauth2`, `/login`, `/.well-known`) to
`GATEWAY_UPSTREAM`. The browser sees one origin, so CORS is not involved and cookies and the CSRF header just work.
`GATEWAY_UPSTREAM` may point at a gateway on another machine (`https://api.example.com`), which keeps the UI on its
own host with no backend changes.

**2. Static mode.** `API_BASE_URL=https://api.example.com`. The UI calls the gateway directly from the browser. The
container then only serves files. On any other static host, upload `dist/frontend/browser`, write `config.json` next to
`index.html`, and send unknown paths to `index.html` (single-page app fallback):

```json
{ "apiBaseUrl": "https://api.example.com" }
```

Static mode needs the backend settings in the next section.

## What changes when the UI and the API are on different origins

Static mode is supported for **sibling sub-domains of one site**, for example `app.example.com` (UI) and
`api.example.com` (gateway). Token refresh uses a CSRF double-submit cookie (`XSRF-TOKEN`) that the UI's script must
read, so the cookie has to be set on the shared parent domain. Two unrelated domains cannot share it; use proxy mode
there.

| Setting | Service | Split value | Why |
|---|---|---|---|
| `API_BASE_URL` | UI | `https://api.example.com` | Where the browser sends API calls. |
| `CORS_ALLOWED_ORIGINS` | gateway | `https://app.example.com` | Exact origins, comma-separated. Wildcards are refused at startup. Empty = CORS off. |
| `CORS_ALLOW_CREDENTIALS` | gateway | `true` (default) | The session cookies must travel with the calls. |
| `COOKIE_DOMAIN` | backend + gateway | `example.com` | Session cookies (backend) and the `XSRF-TOKEN` cookie (gateway) are shared by both sub-domains. |
| `COOKIE_SECURE` | backend | `true` | Cookies only over HTTPS. |
| `COOKIE_SAME_SITE` | backend | `Lax` (default) or `Strict` | Sub-domains of one site are same-site, so `None` is not needed. `None` also requires `COOKIE_SECURE=true`. |
| `APP_BASE_URL` | backend | `https://app.example.com` | Links in emails, OAuth redirects, and the WebAuthn origin. |
| `GATEWAY_BASE_URL` | backend | `https://api.example.com` | Base of the OAuth callback (`<this>/login/oauth2/code/<id>`). In proxy mode it is the UI origin. |
| `WEBAUTHN_RP_ID` | backend | `example.com` or `app.example.com` | Passkeys work on this domain and its sub-domains. Changing it later invalidates registered passkeys. |

## Environment variables per service

- **UI container:** `API_BASE_URL` (empty = proxy mode), `GATEWAY_UPSTREAM` (proxy target, default
  `http://gateway:8090`), `GATEWAY_HOST_HEADER` (`client` keeps the browser's Host, `upstream` sends the gateway's own
  host name, useful behind a TLS endpoint that routes by name).
- **Gateway:** `BACKEND_URL`, `AGENT_SERVICE_URL`, `TSK_AUTH_GATEWAY_JWKS_URL`, `CORS_ALLOWED_ORIGINS`,
  `CORS_ALLOW_CREDENTIALS`, `COOKIE_DOMAIN`.
- **Backend:** `TSK_MASTER_SECRET`, `OWNER_EMAIL`, `OWNER_PASSWORD`, `SPRING_DATASOURCE_*`, `APP_BASE_URL`,
  `GATEWAY_BASE_URL`, `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGIN` (compose sets it from `APP_BASE_URL`), `COOKIE_SECURE`,
  `COOKIE_SAME_SITE`, `COOKIE_DOMAIN`, `DEV_OUTBOX_ENABLED`, `TRUST_PROXY`, optional `GOOGLE_CLIENT_ID` /
  `GOOGLE_CLIENT_SECRET`.
- **Agent service:** `SPRING_DATASOURCE_*`.

`docker/.env.example` lists them with comments.

## Checklist before going live

- [ ] `TSK_MASTER_SECRET` is a fresh `openssl rand -base64 32`, stored outside the repository, and never changes for
      the life of the database.
- [ ] `OWNER_PASSWORD` is strong and unique; the database password is not the compose default.
- [ ] HTTPS in front of the UI and the gateway; `COOKIE_SECURE=true`.
- [ ] `DEV_OUTBOX_ENABLED=false`. The dev outbox shows every email and SMS code at `/dev/outbox`. Configure
      `spring.mail.*` for real delivery.
- [ ] `CORS_ALLOWED_ORIGINS` lists only your UI origin, or stays empty in proxy mode.
- [ ] `APP_BASE_URL`, `GATEWAY_BASE_URL` and `WEBAUTHN_RP_ID` match the public names.
- [ ] `TRUST_PROXY=true` (the default here) reads the client address from `X-Forwarded-For`, and only when the request
      comes from a private-network address. Keep it only if that hop is a proxy you control and that sets the header, so
      per-address lockout counts real clients.
- [ ] Only the UI and the gateway are reachable from the internet; PostgreSQL, the backend and the agent service are not.
- [ ] Google sign-in, if used, has `<GATEWAY_BASE_URL>/login/oauth2/code/google` registered.
