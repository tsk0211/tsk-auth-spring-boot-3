// Checks one load-test run against thresholds.csv, or compares the peak throughput of two runs.
//
//   check   <thresholds.csv> <scenario> <resultsDir>        exit 1 when an "enforce" row misses its target
//   compare <resultsDirOneNode> <resultsDirTwoNodes> [label regex] [minimum factor]
//
// A results folder holds report/statistics.json (the JMeter dashboard), results.jtl and, from the monitor thread,
// jvm-metrics.csv. Runs on the Groovy that ships with JMeter, so nothing else needs installing:
//   java -cp "$JMETER_HOME/lib/*" groovy.ui.GroovyMain tools/check-thresholds.groovy check thresholds.csv s2 results/<run>
import groovy.json.JsonSlurper

final char QUOTE = '"' as char
final char COMMA = ',' as char

List<String> splitCsv(String line, char quote, char comma) {
    List<String> out = []
    StringBuilder cur = new StringBuilder()
    boolean quoted = false
    for (int i = 0; i < line.length(); i++) {
        char c = line.charAt(i)
        if (quoted) {
            if (c == quote) {
                if (i + 1 < line.length() && line.charAt(i + 1) == quote) { cur.append(quote); i++ } else quoted = false
            } else cur.append(c)
        } else if (c == quote) quoted = true
        else if (c == comma) { out << cur.toString(); cur.setLength(0) }
        else cur.append(c)
    }
    out << cur.toString()
    return out
}

/** Best average of successful samples per second over any 30-second window (the whole run if shorter). */
double peakRps(File jtl, String regex, char quote, char comma) {
    if (!jtl.isFile()) return -1
    Map<Long, Long> perSecond = [:]
    jtl.withReader('UTF-8') { r ->
        List<String> header = splitCsv(r.readLine() ?: '', quote, comma)
        int ts = header.indexOf('timeStamp'), lb = header.indexOf('label'), ok = header.indexOf('success')
        if (ts < 0 || lb < 0 || ok < 0) return
        r.eachLine { line ->
            List<String> f = splitCsv(line, quote, comma)
            if (f.size() > [ts, lb, ok].max() && f[ok] == 'true' && f[lb] ==~ regex && f[ts].isLong()) {
                long sec = f[ts].toLong().intdiv(1000)
                perSecond[sec] = (perSecond[sec] ?: 0L) + 1
            }
        }
    }
    if (perSecond.isEmpty()) return 0
    long first = perSecond.keySet().min(), last = perSecond.keySet().max()
    int window = (int) Math.min(30L, last - first + 1)
    double best = 0
    for (long s = first; s + window - 1 <= last; s++) {
        long sum = 0
        for (long k = s; k < s + window; k++) sum += perSecond.get(k) ?: 0L
        best = Math.max(best, sum / (double) window)
    }
    return best
}

/** Per node: lowest heap in the last 20% of the run divided by the lowest heap between 10% and 30% (after warm-up). */
Map<String, Double> heapGrowth(File csv, String nodeRegex) {
    Map<String, Double> result = [:]
    if (!csv.isFile()) return result
    def rows = csv.readLines().drop(1)*.split(',', -1).findAll { it.size() > 2 && it[1] ==~ nodeRegex && it[2] && it[0].isLong() }
    rows.groupBy { it[1] }.each { node, list ->
        List<Long> t = list.collect { it[0].toLong() }
        long t0 = t.min(), span = t.max() - t0
        def floor = { double from, double to ->
            list.findAll { long x = it[0].toLong(); x >= t0 + from * span && x <= t0 + to * span }
                .collect { it[2].toDouble() }.min()
        }
        Double early = floor(0.1, 0.3), late = floor(0.8, 1.0)
        if (early && late) result[node] = late / early
    }
    return result
}

int check(String[] a, char quote, char comma) {
    File thresholds = new File(a[1]), dir = new File(a[3])
    String scenario = a[2]
    File stats = new File(dir, 'report/statistics.json')
    if (!stats.isFile()) { println "FAIL  no ${stats} (did JMeter finish and write the dashboard?)"; return 1 }
    Map<String, Map> s = new JsonSlurper().parse(stats) as Map
    def pick = { String regex -> regex == 'TOTAL' ? [s.Total].findAll() : s.findAll { k, v -> k != 'Total' && k ==~ regex }.values() as List }
    List<String> lines = ["Run ${dir.name}, scenario ${scenario}".toString(), '']
    lines << String.format('%-28s %9s %8s %8s %8s %8s %9s', 'label', 'samples', 'err %', 'p50', 'p95', 'p99', 'per sec')
    s.each { k, v ->
        lines << String.format('%-28s %9d %8.3f %8.0f %8.0f %8.0f %9.1f', k, v.sampleCount as long, v.errorPct as double,
                v.medianResTime as double, v.pct2ResTime as double, v.pct3ResTime as double, v.throughput as double)
    }
    lines << ''
    int failures = 0
    thresholds.readLines().findAll { it.trim() && !it.startsWith('#') && !it.startsWith('scenario,') }.each { row ->
        def (sc, metric, label, limitText, mode) = row.split(',', -1)*.trim()
        if (sc != scenario) return
        double limit = limitText.toDouble()
        List<Map> sel = metric in ['p95', 'p99', 'errorPct', 'minRps'] ? pick(label) : []
        Double value = null
        boolean pass
        switch (metric) {
            case 'p95': value = sel ? sel*.pct2ResTime.collect { it as double }.max() : null; pass = value != null && value <= limit; break
            case 'p99': value = sel ? sel*.pct3ResTime.collect { it as double }.max() : null; pass = value != null && value <= limit; break
            case 'errorPct':
                double n = sel.sum(0d) { it.sampleCount as double }
                double e = sel.sum(0d) { it.errorCount as double }
                value = n > 0 ? 100d * e / n : null; pass = value != null && value <= limit; break
            case 'minRps': value = sel ? sel.sum(0d) { it.throughput as double } : null; pass = value != null && value >= limit; break
            case 'peakRps': value = peakRps(new File(dir, 'results.jtl'), label, quote, comma); pass = value >= limit; break
            case 'heapGrowth':
                Map<String, Double> g = heapGrowth(new File(dir, 'jvm-metrics.csv'), label)
                g.each { node, ratio -> lines << String.format('      heap floor growth %s: %.2f', node, ratio) }
                value = g ? g.values().max() : null; pass = value != null && value <= limit; break
            default: lines << "FAIL  unknown metric ${metric} in ${thresholds}".toString(); failures++; return
        }
        String verdict = mode == 'enforce' ? (pass ? 'PASS' : 'FAIL') : 'INFO'
        if (verdict == 'FAIL') failures++
        String shown = value == null ? 'no samples' : String.format('%.3f', value)
        lines << String.format('%-5s %-10s %-22s %12s  (target %s %s)', verdict, metric, label, shown,
                metric in ['minRps', 'peakRps'] ? '>=' : '<=', limitText)
    }
    lines << '' << (failures ? "${failures} target(s) missed." : 'All enforced targets met.').toString()
    String text = lines.join(System.lineSeparator())
    println text
    new File(dir, 'summary.txt').text = text + System.lineSeparator()
    return failures ? 1 : 0
}

int compare(String[] a, char quote, char comma) {
    String regex = a.length > 3 ? a[3] : 'login password'
    double factor = a.length > 4 ? a[4].toDouble() : 1.7
    double one = peakRps(new File(a[1], 'results.jtl'), regex, quote, comma)
    double two = peakRps(new File(a[2], 'results.jtl'), regex, quote, comma)
    if (one <= 0 || two <= 0) { println "FAIL  no successful '${regex}' samples in one of the runs"; return 1 }
    double ratio = two / one
    println String.format('Peak %s per second: one node %.1f, two nodes %.1f, ratio %.2f (target >= %.2f): %s',
            regex, one, two, ratio, factor, ratio >= factor ? 'PASS' : 'FAIL')
    return ratio >= factor ? 0 : 1
}

if (args.length >= 4 && args[0] == 'check') System.exit(check(args, QUOTE, COMMA))
if (args.length >= 3 && args[0] == 'compare') System.exit(compare(args, QUOTE, COMMA))
System.err.println('usage: check <thresholds.csv> <scenario> <resultsDir> | compare <dirOneNode> <dirTwoNodes> [label regex] [factor]')
System.exit(2)
