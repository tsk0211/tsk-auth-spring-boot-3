#!/usr/bin/env bash
# Starts the three TSK Generic Auth jars on this machine, as it/src/test/java/.../Stack.java does, for the CI load smoke:
# auth service :8080, then agent service :8081, then gateway :8090, against the PostgreSQL at PG_URL.
# Build the library and the jars first (see tsk-generic-auth/README.md). Logs go to LOG_DIR.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"            # tsk-generic-auth
LOG_DIR="${LOG_DIR:-$ROOT/load/results/service-logs}"
PG_URL="${PG_URL:-jdbc:postgresql://localhost:5433/genericauthdb}"
mkdir -p "$LOG_DIR"

# A fresh database each run, so a random master secret and owner password are fine. Never printed.
TSK_MASTER_SECRET="${TSK_MASTER_SECRET:-$(openssl rand -base64 32)}"
OWNER_PASSWORD="${OWNER_PASSWORD:-Owner-$(openssl rand -hex 12)}"

jar_of() {
    local jar
    jar=$(ls "$ROOT/$1"/target/*.jar 2>/dev/null | head -n 1 || true)
    [ -n "$jar" ] || { echo "No jar in $ROOT/$1/target: mvn -f tsk-generic-auth/$1/pom.xml package -DskipTests" >&2; exit 1; }
    echo "$jar"
}

# start <name> <jar> [VAR=value ...]: runs from the log folder so no application.properties nearby can leak in.
start() {
    local name=$1 jar=$2
    shift 2
    (cd "$LOG_DIR" && env "$@" nohup java -jar "$jar" > "$LOG_DIR/$name.log" 2>&1 & echo $! > "$LOG_DIR/$name.pid")
}

wait_up() {
    for _ in $(seq 1 90); do
        curl -fsS -o /dev/null "$2" 2>/dev/null && { echo "$1 is up"; return 0; }
        sleep 2
    done
    echo "$1 did not start; the end of its log:" >&2
    tail -n 80 "$LOG_DIR/$1.log" >&2
    exit 1
}

start auth "$(jar_of backend)" SERVER_PORT=8080 SPRING_DATASOURCE_URL="$PG_URL" \
    TSK_MASTER_SECRET="$TSK_MASTER_SECRET" OWNER_PASSWORD="$OWNER_PASSWORD" DEV_OUTBOX_ENABLED=true \
    TSK_AUTH_CLIENTIP_TRUSTPROXY=true MANAGEMENT_ENDPOINTS_WEB_EXPOSURE_INCLUDE=health,metrics
wait_up auth http://localhost:8080/actuator/health

start agent "$(jar_of agent-service)" SERVER_PORT=8081 SPRING_DATASOURCE_URL="$PG_URL" \
    MANAGEMENT_ENDPOINTS_WEB_EXPOSURE_INCLUDE=health,metrics
wait_up agent http://localhost:8081/actuator/health

start gateway "$(jar_of gateway)" SERVER_PORT=8090 BACKEND_URL=http://localhost:8080 \
    AGENT_SERVICE_URL=http://localhost:8081 TSK_AUTH_GATEWAY_JWKS_URL=http://localhost:8080/.well-known/jwks.json
wait_up gateway http://localhost:8090/api/public/ping
