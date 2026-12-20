package dev.tsk.genericauth.adapt.storage;

import dev.tsk.auth.core.port.AttemptTracker;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;

/** The application's {@link AttemptTracker} (brute-force lockout): counts calls and hands them to a delegate. */
public class AdaptAttemptTracker implements AttemptTracker, AdaptCounted {

    private final AttemptTracker delegate;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptAttemptTracker(AttemptTracker delegate) {
        this.delegate = delegate;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public boolean isLocked(String key) {
        calls.hit("isLocked");
        return delegate.isLocked(key);
    }

    @Override
    public void recordFailure(String key) {
        calls.hit("recordFailure");
        delegate.recordFailure(key);
    }

    @Override
    public void recordSuccess(String key) {
        calls.hit("recordSuccess");
        delegate.recordSuccess(key);
    }
}
