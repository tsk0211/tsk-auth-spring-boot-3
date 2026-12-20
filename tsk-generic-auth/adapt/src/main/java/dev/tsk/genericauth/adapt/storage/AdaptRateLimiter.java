package dev.tsk.genericauth.adapt.storage;

import dev.tsk.auth.core.port.RateLimiter;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;

import java.time.Duration;

/** The application's {@link RateLimiter}: counts calls and hands them to a delegate (all three methods). */
public class AdaptRateLimiter implements RateLimiter, AdaptCounted {

    private final RateLimiter delegate;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptRateLimiter(RateLimiter delegate) {
        this.delegate = delegate;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public Decision tryAcquire(String key, int limit, Duration window) {
        calls.hit("tryAcquire");
        return delegate.tryAcquire(key, limit, window);
    }

    @Override
    public Decision peek(String key, int limit, Duration window) {
        calls.hit("peek");
        return delegate.peek(key, limit, window);
    }

    @Override
    public void reset(String key) {
        calls.hit("reset");
        delegate.reset(key);
    }
}
