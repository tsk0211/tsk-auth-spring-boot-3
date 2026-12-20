@echo off
rem Runs one load scenario against the TSK Generic Auth stack in Docker Desktop; output in load\results\<run>\.
rem
rem   run-load.cmd single^|scale seed^|s1^|s2^|s3^|s4^|s5^|s6^|s7^|smoke ["-Jname=value" ...]
rem   run-load.cmd compare results\<run-one-node> results\<run-two-nodes>
rem
rem Quote each -J argument ("-Jthreads=100"): cmd splits unquoted arguments at "=". JMETER_ARGS works too.
rem Environment: USERS=500  SKIP_SEED=1  SKIP_BUILD=1  RESET_DB=1  DOWN=1  LT_PROJECT=tskga-load
rem Needs docker\.env (copy docker\.env.example and fill in TSK_MASTER_SECRET and OWNER_PASSWORD).
setlocal EnableExtensions EnableDelayedExpansion

set "LOAD_DIR=%~dp0"
set "LOAD_DIR=%LOAD_DIR:~0,-1%"
for %%I in ("%LOAD_DIR%\..\docker") do set "DOCKER_DIR=%%~fI"
if not defined LT_PROJECT set "LT_PROJECT=tskga-load"
if not defined USERS set "USERS=500"
set "FILES=-f docker-compose.yml -f ../load/docker-compose.load.yml"
cd /d "%DOCKER_DIR%" || exit /b 1

if /I "%~1"=="compare" goto compare
set "MODE=%~1"
set "SCENARIO=%~2"
set "PLAN="
if /I "%SCENARIO%"=="seed"  set "PLAN=seed-users"
if /I "%SCENARIO%"=="s1"    set "PLAN=s1-login-burst"
if /I "%SCENARIO%"=="s2"    set "PLAN=s2-api-steady"
if /I "%SCENARIO%"=="s3"    set "PLAN=s3-refresh"
if /I "%SCENARIO%"=="s4"    set "PLAN=s4-jwks"
if /I "%SCENARIO%"=="s5"    set "PLAN=s5-signup-burst"
if /I "%SCENARIO%"=="s6"    set "PLAN=s6-soak"
if /I "%SCENARIO%"=="s7"    set "PLAN=s7-brute-force"
if /I "%SCENARIO%"=="smoke" set "PLAN=smoke"
if not defined PLAN goto usage

set "SERVICES=postgres backend agent-service gateway"
if /I "%MODE%"=="single" (
    set "MODE_ARGS=-JmonitorNodes=backend:8080+agent-service:8081 -JnodeA=backend -JnodeB=backend"
) else if /I "%MODE%"=="scale" (
    set "FILES=-f docker-compose.yml -f docker-compose.scale.yml -f ../load/docker-compose.load.yml"
    set "SERVICES=!SERVICES! redis backend-2 auth-lb"
    set "MODE_ARGS=-JmonitorNodes=backend:8080+backend-2:8080+agent-service:8081 -JnodeA=backend -JnodeB=backend-2"
) else (
    goto usage
)
if not exist "%DOCKER_DIR%\.env" (
    echo Missing %DOCKER_DIR%\.env: copy .env.example and fill it in.
    exit /b 1
)

rem Extra JMeter arguments: JMETER_ARGS, then everything after the scenario.
set "EXTRA=%JMETER_ARGS%"
shift
shift
:collect
if "%~1"=="" goto collected
set "EXTRA=!EXTRA! %1"
shift
goto collect
:collected

for /f %%t in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%t"
set "RUN=%STAMP%-%MODE%-%SCENARIO%"
set "RES=%LOAD_DIR%\results\%RUN%"
mkdir "%RES%" || exit /b 1
echo Run %RUN% -^> %RES%

if not defined SKIP_BUILD (
    call :compose build tsk-auth-base || goto fail
    call :compose build backend agent-service gateway || goto fail
    call :compose --profile load build jmeter || goto fail
)
if defined RESET_DB call :compose --profile load down -v --remove-orphans
call :compose up -d %SERVICES% || goto fail

echo Waiting for the gateway, the agent service and the auth service...
set /a TRIES=0
:waitstack
call :compose exec -T gateway wget -qO- http://localhost:8090/api/public/ping >nul 2>&1 && (
    call :compose exec -T gateway wget -qO- http://localhost:8090/.well-known/jwks.json >nul 2>&1 && goto ready
)
set /a TRIES+=1
if %TRIES% GEQ 60 (
    echo The stack did not come up.
    call :compose ps
    goto fail
)
timeout /t 5 /nobreak >nul
goto waitstack
:ready

(
    echo run=%RUN%
    echo mode=%MODE%
    echo scenario=%SCENARIO%
    echo plan=plans/%PLAN%.jmx
    echo extra=!EXTRA!
) > "%RES%\run.properties"

set "DO_SEED=1"
if defined SKIP_SEED set "DO_SEED="
if /I "%SCENARIO%"=="seed" set "DO_SEED=1"
if defined DO_SEED (
    echo Seeding %USERS% users...
    call :jmeter -n -t plans/seed-users.jmx -q jmeter/user.properties -Jusers=%USERS% -l results/%RUN%/seed.jtl -j results/%RUN%/seed.log || goto fail
    findstr /c:",false," "%RES%\seed.jtl" >nul && echo WARNING: some sign-ups failed while seeding, see %RES%\seed.jtl
)
if /I "%SCENARIO%"=="seed" exit /b 0

start "tskga-docker-stats" /b powershell -NoProfile -ExecutionPolicy Bypass -File "%LOAD_DIR%\scripts\docker-stats.ps1" -Project %LT_PROJECT% -OutFile "%RES%\docker-stats.csv" -StopFile "%RES%\.stop"

echo Running %PLAN% (%MODE%)...
call :jmeter -n -t plans/%PLAN%.jmx -q jmeter/user.properties -JresultsDir=/load/results/%RUN% %MODE_ARGS% !EXTRA! -l results/%RUN%/results.jtl -j results/%RUN%/jmeter.log -e -o results/%RUN%/report
set "JM_EXIT=%ERRORLEVEL%"
type nul > "%RES%\.stop"
if not "%JM_EXIT%"=="0" goto fail

call :checker check thresholds.csv %SCENARIO% results/%RUN%
set "VERDICT=%ERRORLEVEL%"
if defined DOWN call :compose down --remove-orphans
echo.
echo Dashboard: %RES%\report\index.html
echo Summary:   %RES%\summary.txt
exit /b %VERDICT%

:compare
if "%~3"=="" goto usage
for %%A in ("%~2") do set "ONE=results/%%~nxA"
for %%B in ("%~3") do set "TWO=results/%%~nxB"
call :checker compare %ONE% %TWO% "login password" 1.7
exit /b %ERRORLEVEL%

:compose
docker compose -p %LT_PROJECT% %FILES% %*
exit /b %ERRORLEVEL%

:jmeter
rem JMeter runs in its own container on the stack's network; /load is this folder.
docker compose -p %LT_PROJECT% %FILES% --profile load run --rm --no-deps jmeter %*
exit /b %ERRORLEVEL%

:checker
docker compose -p %LT_PROJECT% %FILES% --profile load run --rm --no-deps --entrypoint java jmeter -cp "/opt/jmeter/lib/*" groovy.ui.GroovyMain tools/check-thresholds.groovy %*
exit /b %ERRORLEVEL%

:usage
echo Usage: run-load.cmd single^|scale seed^|s1^|s2^|s3^|s4^|s5^|s6^|s7^|smoke ["-Jname=value" ...]
echo        run-load.cmd compare results\^<run-one-node^> results\^<run-two-nodes^>
exit /b 2

:fail
if defined RES type nul > "%RES%\.stop" 2>nul
echo Load run failed.
exit /b 1
