"""Writes the JMeter plans in ../plans. Run after changing a scenario:  python3 tsk-generic-auth/load/tools/gen_plans.py

Every knob is a JMeter property with a default (-Jname=value overrides it). Labels are shared between plans so that
thresholds.csv can name them: login start, login password, logout, refresh, api whoami, api agents, jwks, sign-up.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from jmx import (cookies, csv, groovy, headers, http, http_defaults, if_ctrl, json_extract, loop, pause, runtime,
                 simple, switch, test_plan, thread_group, throughput, variables, write)

PLANS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'plans')

# A client address from 100.64.0.0/10. It is not a private range, so the auth service (tsk.auth.client-ip.trust-proxy)
# takes it from X-Forwarded-For as the caller's address: per-address limits then see many callers, as in production.
NEXT_IP = """def seq = props.get('lt.ipSeq')
if (seq == null) {
    synchronized (props) {
        seq = props.get('lt.ipSeq') ?: new java.util.concurrent.atomic.AtomicLong(new Random().nextInt(1 << 22))
        props.put('lt.ipSeq', seq)
    }
}
long n = seq.incrementAndGet() % (1L << 22)
vars.put('clientIp', '100.' + (64 + (n >> 16)) + '.' + ((n >> 8) & 255) + '.' + (n & 255))
"""
TOKEN_OLD_MS = 240000   # the access token lives 5 minutes (backend application.yml)


# Builders, not constants: one XML element must not be placed in two parents.
def ip_per_thread():
    return groovy('PreProcessor', 'client address per virtual user',
                  "if (vars.get('clientIp') == null) {\n" + NEXT_IP + "}\n")


def ip_per_iteration():
    return groovy('PreProcessor', 'new client address per iteration',
                  "String iter = String.valueOf(vars.getIteration())\n"
                  "if (vars.get('ipIteration') != iter) {\n    vars.put('ipIteration', iter)\n" + NEXT_IP + "}\n")


def token_time():
    return groovy('PostProcessor', 'remember when the token was issued',
                  "vars.put('tokenAt', String.valueOf(System.currentTimeMillis()))")


def bearer():
    return headers('bearer token', {'Authorization': 'Bearer ${accessToken}'})


TOKEN_OLD = "${__groovy(System.currentTimeMillis() - Long.parseLong(vars.get('tokenAt') ?: '0') > %d,)}" % TOKEN_OLD_MS

MONITOR = """import groovy.json.JsonSlurper
import org.apache.jmeter.services.FileServer
def dir = props.getProperty('resultsDir') ?: new File(FileServer.fileServer.baseDir, '../results/latest').path
def out = new File(dir, 'jvm-metrics.csv')
synchronized (props) {
    out.parentFile.mkdirs()
    if (!out.exists()) out.text = 'epochMs,node,heapUsedBytes,hikariActive,hikariPending,processCpu\\n'
}
def read = { String node, String metric ->
    try {
        // Plain concatenation: JMeter would replace a dollar-brace reference before Groovy sees it.
        def text = new URL('http://' + node + '/actuator/metrics/' + metric).getText([connectTimeout: 2000, readTimeout: 3000])
        new JsonSlurper().parseText(text).measurements[0].value
    } catch (Exception e) { '' }
}
(props.getProperty('monitorNodes') ?: 'backend:8080+agent-service:8081').split('\\\\+').each { n ->
    out << [System.currentTimeMillis(), n, read(n, 'jvm.memory.used?tag=area:heap'), read(n, 'hikaricp.connections.active'),
            read(n, 'hikaricp.connections.pending'), read(n, 'process.cpu.usage')].join(',') + '\\n'
}
SampleResult.setIgnore()
"""

COMMON = {'host': '${__P(host,gateway)}', 'port': '${__P(port,8090)}',
          'usersCsv': '${__P(usersCsv,../data/users.csv)}', 'userPassword': '${__P(userPassword,Load-test-pass-1)}',
          'ceilingMs': '${__P(ceilingMs,5000)}'}


def plan(name, comment, params, groups):
    return test_plan(name, comment, [
        variables('Parameters (override any of them with -Jname=value)', {**COMMON, **params}),
        http_defaults('${host}', '${port}'),
        headers('Common headers', {'Accept': 'application/json', 'User-Agent': 'tsk-generic-auth-load/1.0',
                                   'X-Forwarded-For': '${clientIp}'}),
        *groups])


def p(name, default):
    return '${__P(%s,%s)}' % (name, default)


def users():
    return csv('Seeded users (seed-users.jmx writes this file)', '${usersCsv}', 'email,password')


def login():
    return [http('login start', 'POST', '/v1/auth/sessions', '{"identifier":"${email}"}', expect='201',
                 children=[json_extract('loginId', '$.id')]),
            http('login password', 'POST', '/v1/auth/sessions/${loginId}/factors', '{"value":"${password}"}',
                 expect='201', contains='accessToken',
                 children=[json_extract('accessToken;sessionId', '$.accessToken;$.sessionId'), token_time()])]


def logout():
    return http('logout', 'DELETE', '/v1/auth/sessions/${sessionId}', expect='200', children=[bearer()])


def refresh():
    return http('refresh', 'POST', '/v1/auth/sessions/${sessionId}/tokens', expect='200', contains='accessToken',
                children=[groovy('PreProcessor', 'CSRF header from the XSRF-TOKEN cookie',
                                 "vars.put('xsrf', vars.get('COOKIE_XSRF-TOKEN') ?: '')"),
                          headers('CSRF header', {'X-XSRF-TOKEN': '${xsrf}'}),
                          json_extract('accessToken', '$.accessToken'), token_time()])


def keep_token_fresh():
    return if_ctrl('access token older than 4 minutes (it lives 5)', TOKEN_OLD, [refresh()])


def api_call():
    pick = "${__groovy(java.util.concurrent.ThreadLocalRandom.current().nextBoolean() ? 'whoami' : 'agents',)}"
    return switch('half whoami, half agents', pick, [
        simple('whoami', [http('api whoami', 'GET', '/api/whoami', expect='200', children=[bearer()])]),
        simple('agents', [http('api agents', 'GET', '/api/agents', expect='200', children=[bearer()])])])


def signup(email):
    body = '{"email":"%s","password":"${userPassword}","displayName":"Load Test"}' % email
    return http('sign-up', 'POST', '/v1/auth/accounts', body, expect='201')


def jwks():
    return http('jwks', 'GET', '/.well-known/jwks.json', expect='200', contains='"keys"')


def rate(per_second_var):
    return throughput('target rate (samples per second x 60)', '${__jexl3(${%s} * 60,)}' % per_second_var)


def monitor():
    return thread_group('_monitor', '1', '0',
                        [pause('every 15 s', p('monitorEveryMs', 15000)), groovy('Sampler', '_monitor jvm', MONITOR)],
                        duration='${__jexl3(${duration} + ${ramp} + 30,)}',
                        comment='Writes heap, DB pool and CPU of every node in monitorNodes to <resultsDir>/jvm-metrics.csv')


def load(threads, ramp, duration, **more):
    return {'threads': p('threads', threads), 'ramp': p('ramp', ramp), 'duration': p('duration', duration),
            **{k: p(k, v) for k, v in more.items()}}


def seed_plan():
    script = """import org.apache.jmeter.services.FileServer
def f = new File(vars.get('usersCsv'))
if (!f.absolute) f = new File(FileServer.fileServer.baseDir, vars.get('usersCsv'))
f.parentFile.mkdirs()
int n = vars.get('users') as int
f.withWriter('UTF-8') { w ->
    w << 'email,password\\n'
    (1..n).each { w << String.format('%s-%05d@example.com,%s\\n', vars.get('userPrefix'), it, vars.get('userPassword')) }
}
log.info('Wrote ' + n + ' users to ' + f)
SampleResult.setIgnore()
"""
    up = http('sign-up', 'POST', '/v1/auth/accounts',
              '{"email":"${email}","password":"${password}","displayName":"Load Test"}', expect='201|409')
    return plan('Seed users', 'Writes users.csv and signs every user up (201, or 409 when the user already exists).',
                {'users': p('users', 500), 'userPrefix': p('userPrefix', 'lt'), 'seedThreads': p('seedThreads', 10)},
                [thread_group('_setup', '1', '0', [groovy('Sampler', '_setup write users csv', script)], loops='1',
                              setup=True),
                 thread_group('Sign up', '${seedThreads}', '5', [
                     ip_per_iteration(), csv('users to create', '${usersCsv}', 'email,password', False, True), up])])


def s1():
    return plan('S1 password-login burst',
                'Ramps virtual users up over the whole run, each logging in and out as fast as it can. The peak of '
                '"login password" per second before p95 passes 800 ms is the answer. Target: p95 login < 800 ms.',
                load(100, 300, 360),
                [thread_group('Login and out', '${threads}', '${ramp}', [ip_per_iteration(), cookies(True), users(),
                                                                         *login(), logout()],
                              duration='${duration}'), monitor()])


def s2():
    return plan('S2 steady API through the gateway',
                'Each user logs in once, then calls /api/whoami and /api/agents at a shared fixed rate. '
                'Target: 95% under 300 ms at 200 requests/s, errors < 0.1%.',
                load(80, 60, 300, rps=200),
                [thread_group('API users', '${threads}', '${ramp}', [
                    ip_per_thread(), cookies(False), users(), rate('rps'), *login(),
                    runtime('for the run duration', '${duration}', [keep_token_fresh(), api_call()]),
                    logout()], loops='1'), monitor()])


def s3():
    return plan('S3 token refresh', 'Each user logs in once, then refreshes its session at a shared fixed rate.',
                load(40, 30, 300, rps=50),
                [thread_group('Refreshing users', '${threads}', '${ramp}', [
                    ip_per_thread(), cookies(False), users(), rate('rps'), *login(),
                    runtime('for the run duration', '${duration}', [refresh()]), logout()], loops='1'), monitor()])


def s4():
    return plan('S4 JWKS lookups', 'Anonymous GET /.well-known/jwks.json through the gateway at a fixed rate.',
                load(20, 10, 300, rps=300),
                [thread_group('JWKS readers', '${threads}', '${ramp}', [ip_per_iteration(), rate('rps'), jwks()],
                              duration='${duration}'), monitor()])


def s5():
    return plan('S5 sign-up burst', 'New accounts as fast as the service takes them (each one hashes a password).',
                load(20, 30, 180),
                [thread_group('New users', '${threads}', '${ramp}',
                              [ip_per_iteration(), signup('su-${__UUID()}@example.com')], duration='${duration}'),
                 monitor()])


def s6():
    mix = ("${__groovy(int r = java.util.concurrent.ThreadLocalRandom.current().nextInt(100); "
           "r < ${mixApi} ? 'api' : r < ${mixApi} + ${mixRefresh} ? 'refresh' : "
           "r < ${mixApi} + ${mixRefresh} + ${mixLogin} ? 'login' : 'signup',)}")
    relogin = [*login(), http('end other sessions', 'DELETE', '/v1/auth/sessions?exclude=current', expect='200',
                              children=[bearer()])]
    return plan('S6 mixed soak',
                'Operation mix per iteration: 70% API call, 20% refresh, 8% re-login (3 requests), 2% sign-up. '
                'Watch heap and DB pool in jvm-metrics.csv: the heap floor must not keep rising.',
                load(60, 120, 1800, rps=100, mixApi=70, mixRefresh=20, mixLogin=8),
                [thread_group('Mixed users', '${threads}', '${ramp}', [
                    ip_per_thread(), cookies(False), users(), rate('rps'), *login(),
                    runtime('for the run duration', '${duration}', [keep_token_fresh(), switch('operation mix', mix, [
                        simple('api', [api_call()]), simple('refresh', [refresh()]), simple('login', relogin),
                        simple('signup', [signup('soak-${__UUID()}@example.com')])])]),
                    logout()], loops='1'), monitor()])


def s7():
    choose = """int n = (vars.get('attempt') ?: '0') as int
vars.put('attempt', String.valueOf(n + 1))
vars.put('node', n % 2 == 0 ? vars.get('nodeA') : vars.get('nodeB'))
int perIp = vars.get('ROTATE') as int
if (perIp > 0 && n % perIp == 0) {
""" + NEXT_IP + "}\n"
    fresh = "vars.put('victim', 'bf-' + UUID.randomUUID().toString().substring(0, 12) + '@example.com')\n" \
            "vars.put('attempt', '0')\n" + NEXT_IP

    def victim(label):
        body = '{"email":"${victim}","password":"${userPassword}","displayName":"Brute Force"}'
        return http(label, 'POST', '/v1/auth/accounts', body, expect='201', host='${nodeA}', port='${nodePort}',
                    children=[groovy('PreProcessor', 'new victim, new address', fresh)])

    def attempt(rotate, password, label, expect, contains=None):
        pre = groovy('PreProcessor', 'alternate nodes' + (', new address every %s' % rotate if rotate else ''),
                     choose.replace("vars.get('ROTATE')", "'%s'" % rotate))
        return [http('bf start', 'POST', '/v1/auth/sessions', '{"identifier":"${victim}"}', expect='201',
                     host='${node}', port='${nodePort}', children=[pre, json_extract('loginId', '$.id')]),
                http(label, 'POST', '/v1/auth/sessions/${loginId}/factors', '{"value":"%s"}' % password,
                     expect=expect, contains=contains, host='${node}', port='${nodePort}')]

    wrong = 'wrong-${__Random(10000,99999)}-pass'
    return plan('S7 brute force across both auth nodes',
                'Wrong passwords alternate between nodeA and nodeB (login start and password on the same node). '
                'After ipLimit failures from one address the right password must get "Too many failed attempts"; '
                'after accountLimit failures from many addresses the account must be locked. Both hold only when '
                'the nodes share their counters (Redis) or when there is one node.',
                {'nodeA': p('nodeA', 'backend'), 'nodeB': p('nodeB', 'backend'), 'nodePort': p('nodePort', 8080),
                 'victims': p('victims', 4), 'ipLimit': p('ipLimit', 5), 'accountLimit': p('accountLimit', 10)},
                [thread_group('Attackers', '${victims}', '1', [cookies(True), simple('per-address lockout', [
                    victim('bf sign-up'),
                    loop('ipLimit wrong passwords, one address', '${ipLimit}', attempt(0, wrong, 'bf wrong', '401')),
                    *attempt(0, '${userPassword}', 'bf check address lock', '401', 'Too many failed attempts')]),
                    simple('per-account lock', [
                        victim('bf sign-up'),
                        loop('accountLimit wrong passwords, 2 per address', '${accountLimit}',
                             attempt(2, wrong, 'bf wrong', '401')),
                        *attempt(2, '${userPassword}', 'bf check account lock', '401', 'locked')])], loops='1')])


def smoke():
    api = thread_group('API', p('apiThreads', 5), '5', [
        ip_per_thread(), cookies(False), users(), rate('apiRps'), *login(),
        runtime('for the run duration', '${duration}', [keep_token_fresh(), api_call()]), logout()], loops='1')
    ref = thread_group('Refresh', p('refreshThreads', 3), '5', [
        ip_per_thread(), cookies(False), users(), rate('refreshRps'), *login(),
        runtime('for the run duration', '${duration}', [refresh()]), logout()], loops='1')
    keys = thread_group('JWKS', '2', '5', [ip_per_iteration(), rate('jwksRps'), jwks()], duration='${duration}')
    return plan('Smoke: S2 + S3 + S4 at low load', 'CI smoke: fails on > 1% errors or p95 > 1500 ms.',
                {'duration': p('duration', 90), 'apiRps': p('apiRps', 20), 'refreshRps': p('refreshRps', 5),
                 'jwksRps': p('jwksRps', 10)}, [api, ref, keys])


if __name__ == '__main__':
    for name, build in [('seed-users', seed_plan), ('s1-login-burst', s1), ('s2-api-steady', s2),
                        ('s3-refresh', s3), ('s4-jwks', s4), ('s5-signup-burst', s5), ('s6-soak', s6),
                        ('s7-brute-force', s7), ('smoke', smoke)]:
        write(os.path.join(PLANS, name + '.jmx'), build())
        print('wrote plans/%s.jmx' % name)
