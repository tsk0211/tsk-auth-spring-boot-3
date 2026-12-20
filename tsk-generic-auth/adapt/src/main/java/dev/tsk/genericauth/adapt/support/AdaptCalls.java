package dev.tsk.genericauth.adapt.support;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Counts calls per method name. Each replacement holds one, so a test can prove that the library called the
 * application's code (and which method) instead of its own.
 */
public final class AdaptCalls {

    private final Map<String, AtomicLong> counts = new ConcurrentHashMap<>();

    /** Records one call of {@code method}. */
    public void hit(String method) {
        counts.computeIfAbsent(method, m -> new AtomicLong()).incrementAndGet();
    }

    /** Calls of {@code method} so far. */
    public long count(String method) {
        AtomicLong n = counts.get(method);
        return n == null ? 0 : n.get();
    }

    /** Calls of every method together. */
    public long total() {
        return counts.values().stream().mapToLong(AtomicLong::get).sum();
    }
}
