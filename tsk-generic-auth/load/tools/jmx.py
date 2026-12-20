"""A tiny builder for JMeter 5.6 test plans (.jmx), used by gen_plans.py.

Every builder returns a node: (xml element, [child nodes]). write() lays the nodes out the way JMeter stores them,
each element followed by a <hashTree> holding its children, so the result opens and saves normally in the JMeter GUI.
"""
import xml.etree.ElementTree as ET
import zlib


def _prop(tag, name, value):
    e = ET.Element(tag, name=name)
    e.text = value
    return e


def s(name, value):
    return _prop('stringProp', name, str(value))


def b(name, value):
    return _prop('boolProp', name, 'true' if value else 'false')


def i(name, value):
    return _prop('intProp', name, str(value))


def coll(name, items):
    e = ET.Element('collectionProp', name=name)
    e.extend(items)
    return e


def eprop(name, etype, props, **attrs):
    e = ET.Element('elementProp', name=name, elementType=etype, **attrs)
    e.extend(props)
    return e


def node(tag, gui, test, name, props, children=(), comment=None):
    e = ET.Element(tag, guiclass=gui, testclass=test, testname=name, enabled='true')
    if comment:
        e.append(s('TestPlan.comments', comment))
    e.extend(props)
    return e, list(children)


def _arguments(values):
    items = [eprop(k, 'Argument', [s('Argument.name', k), s('Argument.value', v), s('Argument.metadata', '=')])
             for k, v in values.items()]
    return [coll('Arguments.arguments', items)]


def _no_args():
    return eprop('HTTPsampler.Arguments', 'Arguments', [coll('Arguments.arguments', [])],
                 guiclass='HTTPArgumentsPanel', testclass='Arguments', testname='Variables')


# ── plan, configuration and thread groups ───────────────────────────────────

def test_plan(name, comment, children):
    udv = eprop('TestPlan.user_defined_variables', 'Arguments', [coll('Arguments.arguments', [])],
                guiclass='ArgumentsPanel', testclass='Arguments', testname='User Defined Variables')
    return node('TestPlan', 'TestPlanGui', 'TestPlan', name,
                [b('TestPlan.functional_mode', False), b('TestPlan.serialize_threadgroups', False),
                 b('TestPlan.tearDown_on_shutdown', True), udv], children, comment)


def variables(name, values):
    return node('Arguments', 'ArgumentsPanel', 'Arguments', name, _arguments(values))


def http_defaults(host, port):
    return node('ConfigTestElement', 'HttpDefaultsGui', 'ConfigTestElement', 'HTTP defaults',
                [_no_args(), s('HTTPSampler.domain', host), s('HTTPSampler.port', port),
                 s('HTTPSampler.protocol', 'http'), s('HTTPSampler.implementation', 'HttpClient4'),
                 s('HTTPSampler.connect_timeout', '5000'), s('HTTPSampler.response_timeout', '30000')])


def headers(name, values):
    items = [eprop(k, 'Header', [s('Header.name', k), s('Header.value', v)]) for k, v in values.items()]
    return node('HeaderManager', 'HeaderPanel', 'HeaderManager', name, [coll('HeaderManager.headers', items)])


def cookies(clear_each_iteration):
    return node('CookieManager', 'CookiePanel', 'CookieManager', 'Cookies (one jar per virtual user)',
                [coll('CookieManager.cookies', []), b('CookieManager.clearEachIteration', clear_each_iteration),
                 b('CookieManager.controlledByThreadGroup', False), s('CookieManager.policy', 'standard'),
                 s('CookieManager.implementation', 'org.apache.jmeter.protocol.http.control.HC4CookieHandler')])


def csv(name, filename, names, recycle=True, stop_thread=False):
    return node('CSVDataSet', 'TestBeanGUI', 'CSVDataSet', name,
                [s('delimiter', ','), s('fileEncoding', 'UTF-8'), s('filename', filename),
                 b('ignoreFirstLine', True), b('quotedData', False), b('recycle', recycle),
                 s('shareMode', 'shareMode.all'), b('stopThread', stop_thread), s('variableNames', names)])


def thread_group(name, threads, ramp, children, loops='-1', duration=None, setup=False, comment=None):
    tag, gui = ('SetupThreadGroup', 'SetupThreadGroupGui') if setup else ('ThreadGroup', 'ThreadGroupGui')
    loop = eprop('ThreadGroup.main_controller', 'LoopController',
                 [b('LoopController.continue_forever', False), s('LoopController.loops', loops)],
                 guiclass='LoopControlPanel', testclass='LoopController', testname='Loop Controller')
    return node(tag, gui, tag, name,
                [s('ThreadGroup.on_sample_error', 'continue'), loop, s('ThreadGroup.num_threads', threads),
                 s('ThreadGroup.ramp_time', ramp), b('ThreadGroup.scheduler', duration is not None),
                 s('ThreadGroup.duration', duration or ''), s('ThreadGroup.delay', ''),
                 b('ThreadGroup.same_user_on_next_iteration', True)], children, comment)


# ── samplers, assertions, extractors, scripts ───────────────────────────────

def http(name, method, path, body=None, expect=None, contains=None, ceiling='${ceilingMs}', host='', port='',
         children=()):
    """An HTTP request. The status assertion comes first: it ignores JMeter's own 4xx/5xx verdict (so a 401 can be the
    expected answer), and an assertion that ignores the status must run before the others or it would hide them."""
    props, kids = [], []
    if body is not None:
        arg = eprop('', 'HTTPArgument', [b('HTTPArgument.always_encode', False), s('Argument.value', body),
                                         s('Argument.metadata', '=')])
        props += [b('HTTPSampler.postBodyRaw', True),
                  eprop('HTTPsampler.Arguments', 'Arguments', [coll('Arguments.arguments', [arg])])]
        kids.append(headers('JSON body', {'Content-Type': 'application/json'}))
    else:
        props.append(_no_args())
    props += [s('HTTPSampler.domain', host), s('HTTPSampler.port', port), s('HTTPSampler.path', path),
              s('HTTPSampler.method', method), s('HTTPSampler.contentEncoding', 'UTF-8'),
              b('HTTPSampler.follow_redirects', False), b('HTTPSampler.auto_redirects', False),
              b('HTTPSampler.use_keepalive', True), b('HTTPSampler.DO_MULTIPART_POST', False)]
    if expect:
        kids.append(_assertion('status ' + expect, 'Assertion.response_code', expect, 1, True))
    if contains:
        kids.append(_assertion('body has ' + contains, 'Assertion.response_data', contains, 16, False))
    if ceiling:
        kids.append(node('DurationAssertion', 'DurationAssertionGui', 'DurationAssertion', 'hard ceiling (ms)',
                         [s('DurationAssertion.duration', ceiling)]))
    return node('HTTPSamplerProxy', 'HttpTestSampleGui', 'HTTPSamplerProxy', name, props, kids + list(children))


def _assertion(name, field, text, test_type, ignore_status):
    return node('ResponseAssertion', 'AssertionGui', 'ResponseAssertion', name,
                [coll('Asserion.test_strings', [s(str(zlib.crc32(text.encode())), text)]),   # JMeter's own spelling
                 s('Assertion.custom_message', ''), s('Assertion.test_field', field),
                 b('Assertion.assume_success', ignore_status), i('Assertion.test_type', test_type)])


def json_extract(names, paths):
    n = len(names.split(';'))
    return node('JSONPostProcessor', 'JSONPostProcessorGui', 'JSONPostProcessor', 'extract ' + names,
                [s('JSONPostProcessor.referenceNames', names), s('JSONPostProcessor.jsonPathExprs', paths),
                 s('JSONPostProcessor.match_numbers', ';'.join(['1'] * n)),
                 s('JSONPostProcessor.defaultValues', ';'.join(['NOT_FOUND'] * n))])


def groovy(kind, name, script):
    """kind: PreProcessor, PostProcessor or Sampler."""
    tag = 'JSR223' + kind
    return node(tag, 'TestBeanGUI', tag, name, [s('scriptLanguage', 'groovy'), s('parameters', ''),
                                                 s('filename', ''), s('cacheKey', 'true'), s('script', script)])


# ── logic controllers and timers ────────────────────────────────────────────

def simple(name, children):
    return node('GenericController', 'LogicControllerGui', 'GenericController', name, [], children)


def if_ctrl(name, condition, children):
    return node('IfController', 'IfControllerPanel', 'IfController', name,
                [s('IfController.condition', condition), b('IfController.evaluateAll', False),
                 b('IfController.useExpression', True)], children)


def runtime(name, seconds, children):
    return node('RunTime', 'RunTimeGui', 'RunTime', name, [s('RunTime.seconds', seconds)], children)


def loop(name, count, children):
    return node('LoopController', 'LoopControlPanel', 'LoopController', name,
                [b('LoopController.continue_forever', True), s('LoopController.loops', count)], children)


def switch(name, value, children):
    return node('SwitchController', 'SwitchControllerGui', 'SwitchController', name,
                [s('SwitchController.value', value)], children)


def throughput(name, per_minute):
    """Constant Throughput Timer shared by all active threads of its thread group (calcMode 4)."""
    return node('ConstantThroughputTimer', 'TestBeanGUI', 'ConstantThroughputTimer', name,
                [i('calcMode', 4), s('throughput', per_minute)])


def pause(name, ms):
    return node('ConstantTimer', 'ConstantTimerGui', 'ConstantTimer', name, [s('ConstantTimer.delay', ms)])


# ── output ──────────────────────────────────────────────────────────────────

def _add(tree, n):
    element, children = n
    tree.append(element)
    sub = ET.SubElement(tree, 'hashTree')
    for child in children:
        _add(sub, child)


def write(path, plan):
    root = ET.Element('jmeterTestPlan', version='1.2', properties='5.0', jmeter='5.6.3')
    _add(ET.SubElement(root, 'hashTree'), plan)
    ET.indent(root, '  ')
    with open(path, 'wb') as f:
        ET.ElementTree(root).write(f, encoding='UTF-8', xml_declaration=True)
        f.write(b'\n')
