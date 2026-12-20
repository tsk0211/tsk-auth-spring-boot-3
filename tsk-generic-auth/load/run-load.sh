#!/usr/bin/env bash
# Runs one load scenario against the TSK Generic Auth stack in Docker; everything lands in load/results/<run>/.
#
#   ./run-load.sh <single|scale> <seed|s1|s2|s3|s4|s5|s6|s7|smoke> [-Jname=value ...]
#   ./run-load.sh compare <results/run-one-node> <results/run-two-nodes> ["label regex"] [factor]
#
# Environment: USERS=500 (users to seed)  SKIP_SEED=1  SKIP_BUILD=1  RESET_DB=1 (fresh database first)
#              DOWN=1 (stop the stack afterwards)  STATS_EVERY=5 (seconds)  LT_PROJECT=tskga-load (compose project)
# Needs docker/.env (copy docker/.env.example and fill in TSK_MASTER_SECRET and OWNER_PASSWORD).
set -euo pipefail

LOAD_DIR="$(cd "$(dirname "$0")" && pwd)"
DOCKER_DIR="$(cd "$LOAD_DIR/../docker" && pwd)"
PROJECT="${LT_PROJECT:-tskga-load}"
FILES=(-f docker-compose.yml -f ../load/docker-compose.load.yml)

usage() { sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }
compose() { (cd "$DOCKER_DIR" && docker compose -p "$PROJECT" "${FILES[@]}" "$@"); }
# JMeter runs in its own container on the stack's network; /load is this folder.
jmeter() { compose --profile load run --rm --no-deps --user "$(id -u):$(id -g)" jmeter "$@"; }
groovy() {
    compose --profile load run --rm --no-deps --user "$(id -u):$(id -g)" --entrypoint java jmeter \
        -cp '/opt/jmeter/lib/*' groovy.ui.GroovyMain tools/check-thresholds.groovy "$@"
}

[ $# -ge 1 ] || usage
if [ "$1" = compare ]; then
    [ $# -ge 3 ] || usage
    groovy compare "results/$(basename "$2")" "results/$(basename "$3")" "${4:-login password}" "${5:-1.7}"
    exit $?
fi

[ $# -ge 2 ] || usage
MODE="$1"; SCENARIO="$2"; shift 2
case "$SCENARIO" in
    seed) PLAN=seed-users ;;        s1) PLAN=s1-login-burst ;;  s2) PLAN=s2-api-steady ;;
    s3) PLAN=s3-refresh ;;          s4) PLAN=s4-jwks ;;         s5) PLAN=s5-signup-burst ;;
    s6) PLAN=s6-soak ;;             s7) PLAN=s7-brute-force ;;  smoke) PLAN=smoke ;;
    *) usage ;;
esac
SERVICES=(postgres backend agent-service gateway)
case "$MODE" in
    single)
        MODE_ARGS=(-JmonitorNodes=backend:8080+agent-service:8081 -JnodeA=backend -JnodeB=backend) ;;
    scale)
        FILES=(-f docker-compose.yml -f docker-compose.scale.yml -f ../load/docker-compose.load.yml)
        SERVICES+=(redis backend-2 auth-lb)
        MODE_ARGS=(-JmonitorNodes=backend:8080+backend-2:8080+agent-service:8081 -JnodeA=backend -JnodeB=backend-2) ;;
    *) usage ;;
esac
[ -f "$DOCKER_DIR/.env" ] || { echo "Missing $DOCKER_DIR/.env: copy .env.example and fill it in." >&2; exit 1; }

RUN="$(date +%Y%m%d-%H%M%S)-$MODE-$SCENARIO"
RES="$LOAD_DIR/results/$RUN"
mkdir -p "$RES"
echo "Run $RUN -> $RES"

if [ -z "${SKIP_BUILD:-}" ]; then
    compose build tsk-auth-base                 # the services' images build on top of it
    compose build backend agent-service gateway
    compose --profile load build jmeter
fi
[ -n "${RESET_DB:-}" ] && compose --profile load down -v --remove-orphans
compose up -d "${SERVICES[@]}"

echo "Waiting for the gateway, the agent service and the auth service..."
for i in $(seq 1 60); do
    if compose exec -T gateway wget -qO- http://localhost:8090/api/public/ping >/dev/null 2>&1 &&
       compose exec -T gateway wget -qO- http://localhost:8090/.well-known/jwks.json >/dev/null 2>&1; then
        break
    fi
    [ "$i" -eq 60 ] && { echo "The stack did not come up." >&2; compose ps; exit 1; }
    sleep 5
done

{
    echo "run=$RUN"; echo "mode=$MODE"; echo "scenario=$SCENARIO"; echo "plan=plans/$PLAN.jmx"
    echo "extra=$*"; echo "commit=$(git -C "$LOAD_DIR" rev-parse --short HEAD 2>/dev/null || echo unknown)"
    echo "docker=$(docker info --format '{{.NCPU}} CPUs, {{.MemTotal}} bytes, {{.OperatingSystem}}')"
} > "$RES/run.properties"

if [ -z "${SKIP_SEED:-}" ] || [ "$SCENARIO" = seed ]; then
    echo "Seeding ${USERS:-500} users..."
    jmeter -n -t plans/seed-users.jmx -q jmeter/user.properties -Jusers="${USERS:-500}" \
        -l "results/$RUN/seed.jtl" -j "results/$RUN/seed.log"
    failed=$(grep -c ',false,' "$RES/seed.jtl" || true)
    [ "$failed" = 0 ] || echo "WARNING: $failed sign-ups failed while seeding (see $RES/seed.jtl)." >&2
    [ "$SCENARIO" = seed ] && exit 0
fi

# docker stats of this project's containers (JMeter's included) every few seconds, until the run ends.
stats_loop() {
    echo "epochSeconds,container,cpuPercent,memUsage,memPercent,netIO,blockIO,pids" > "$RES/docker-stats.csv"
    while [ ! -f "$RES/.stop" ]; do
        ids=$(docker ps -q --filter "label=com.docker.compose.project=$PROJECT" || true)
        if [ -n "$ids" ]; then
            # shellcheck disable=SC2086
            docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}},{{.MemPerc}},{{.NetIO}},{{.BlockIO}},{{.PIDs}}' $ids \
                2>/dev/null | sed "s/^/$(date +%s),/" >> "$RES/docker-stats.csv" || true
        fi
        sleep "${STATS_EVERY:-5}"
    done
}
stats_loop &
STATS_PID=$!
trap 'touch "$RES/.stop"; wait "$STATS_PID" 2>/dev/null || true; rm -f "$RES/.stop"' EXIT

echo "Running $PLAN ($MODE)..."
jmeter -n -t "plans/$PLAN.jmx" -q jmeter/user.properties -JresultsDir="/load/results/$RUN" "${MODE_ARGS[@]}" "$@" \
    -l "results/$RUN/results.jtl" -j "results/$RUN/jmeter.log" -e -o "results/$RUN/report"

set +e
groovy check thresholds.csv "$SCENARIO" "results/$RUN"
verdict=$?
set -e
[ -n "${DOWN:-}" ] && compose down --remove-orphans
echo
echo "Dashboard: $RES/report/index.html"
echo "Summary:   $RES/summary.txt   docker stats: $RES/docker-stats.csv   JVM: $RES/jvm-metrics.csv"
exit $verdict
