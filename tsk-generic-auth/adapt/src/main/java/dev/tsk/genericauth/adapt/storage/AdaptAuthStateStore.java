package dev.tsk.genericauth.adapt.storage;

import dev.tsk.auth.core.model.AuthState;
import dev.tsk.auth.core.port.AuthStateStore;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;

import java.time.Duration;
import java.util.Optional;

/** The application's {@link AuthStateStore} (half-finished logins): counts calls and hands them to a delegate. */
public class AdaptAuthStateStore implements AuthStateStore, AdaptCounted {

    private final AuthStateStore delegate;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptAuthStateStore(AuthStateStore delegate) {
        this.delegate = delegate;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public void put(String key, AuthState state, Duration ttl) {
        calls.hit("put");
        delegate.put(key, state, ttl);
    }

    @Override
    public Optional<AuthState> get(String key) {
        calls.hit("get");
        return delegate.get(key);
    }

    @Override
    public void delete(String key) {
        calls.hit("delete");
        delegate.delete(key);
    }
}
