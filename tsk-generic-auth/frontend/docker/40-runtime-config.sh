#!/bin/sh
# Runs when the container starts (the nginx image runs every executable /docker-entrypoint.d/*.sh before nginx).
# Writes config.json, which the UI reads before it boots, and picks the nginx site:
#   API_BASE_URL empty (default)  proxy mode: nginx forwards the API paths to GATEWAY_UPSTREAM; one origin.
#   API_BASE_URL=https://api...   static mode: nginx serves files only; the browser calls the gateway directly.
set -eu

HTML=/usr/share/nginx/html
SITES=/etc/nginx/tsk
SITE=/etc/nginx/conf.d/default.conf
API_BASE_URL="${API_BASE_URL:-}"
GATEWAY_UPSTREAM="${GATEWAY_UPSTREAM:-http://gateway:8090}"
GATEWAY_HOST_HEADER="${GATEWAY_HOST_HEADER:-client}"

fail() { echo "40-runtime-config: $1" >&2; exit 1; }
matches() { printf '%s' "$1" | grep -Eq "$2"; }

if [ -n "$API_BASE_URL" ]; then
  # Only characters that need no escaping in JSON or sed: scheme, host, optional port and path.
  matches "$API_BASE_URL" '^https?://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~/-]*)?$' \
    || fail "API_BASE_URL must be an http(s) URL with no query, for example https://api.example.com"
  cp "$SITES/site-static.conf" "$SITE"
  echo "40-runtime-config: static mode, the browser calls the gateway at $API_BASE_URL"
else
  # A regex location cannot proxy_pass to a URL with a path, so scheme, host and port only.
  matches "$GATEWAY_UPSTREAM" '^https?://[A-Za-z0-9.-]+(:[0-9]+)?$' \
    || fail "GATEWAY_UPSTREAM must be scheme://host[:port], for example http://gateway:8090"
  case "$GATEWAY_HOST_HEADER" in
    client)   host_header='$host' ;;        # the host the browser used (the gateway sees the UI's host)
    upstream) host_header='$proxy_host' ;;  # the gateway's own host name, for a gateway behind its own proxy
    *) fail "GATEWAY_HOST_HEADER must be client or upstream" ;;
  esac
  sed -e "s|__GATEWAY_UPSTREAM__|$GATEWAY_UPSTREAM|" -e "s|__GATEWAY_HOST__|$host_header|" \
    "$SITES/site-proxy.conf.template" > "$SITE"
  echo "40-runtime-config: proxy mode, API paths go to $GATEWAY_UPSTREAM"
fi

printf '{ "apiBaseUrl": "%s" }\n' "$API_BASE_URL" > "$HTML/config.json"
