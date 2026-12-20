package dev.tsk.genericauth.adapt.login;

import org.springframework.stereotype.Component;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * One-time sign-in codes for {@link AdaptLoginCodeAuthProvider}: how the application hands them out (a kiosk, a
 * support agent, a paper letter) is its own business. A code works once, for one account, for five minutes.
 */
@Component
public class AdaptLoginCodeBook {

    static final Duration LIFETIME = Duration.ofMinutes(5);

    private record Entry(String code, Instant expiresAt) { }

    private final Map<String, Entry> byUser = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final Clock clock;

    public AdaptLoginCodeBook() {
        this(Clock.systemUTC());
    }

    AdaptLoginCodeBook(Clock clock) {
        this.clock = clock;
    }

    /** Issues a new code for the account, replacing any earlier one. */
    public String issue(String userId) {
        String code = String.format("%08d", random.nextInt(100_000_000));
        byUser.put(userId, new Entry(code, clock.instant().plus(LIFETIME)));
        return code;
    }

    /** True once for a matching, unexpired code; the code is used up either way when it matches. */
    boolean redeem(String userId, String code) {
        if (userId == null || code == null) return false;
        Entry entry = byUser.get(userId);
        if (entry == null || clock.instant().isAfter(entry.expiresAt())) return false;
        boolean same = MessageDigest.isEqual(entry.code().getBytes(), code.trim().getBytes());
        if (same) byUser.remove(userId, entry);
        return same;
    }
}
