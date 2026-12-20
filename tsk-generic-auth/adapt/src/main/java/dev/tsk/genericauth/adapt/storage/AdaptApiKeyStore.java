package dev.tsk.genericauth.adapt.storage;

import dev.tsk.auth.core.model.ApiKey;
import dev.tsk.auth.core.port.ApiKeyStore;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/** The application's {@link ApiKeyStore}: counts calls and hands them to a delegate. */
public class AdaptApiKeyStore implements ApiKeyStore, AdaptCounted {

    private final ApiKeyStore delegate;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptApiKeyStore(ApiKeyStore delegate) {
        this.delegate = delegate;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public ApiKey save(ApiKey apiKey) {
        calls.hit("save");
        return delegate.save(apiKey);
    }

    @Override
    public ApiKey create(ApiKey apiKey) {
        calls.hit("create");
        return delegate.create(apiKey);
    }

    @Override
    public Optional<ApiKey> findByHashedKey(String hashedKey) {
        calls.hit("findByHashedKey");
        return delegate.findByHashedKey(hashedKey);
    }

    @Override
    public List<ApiKey> findByUserId(String userId) {
        calls.hit("findByUserId");
        return delegate.findByUserId(userId);
    }

    @Override
    public Optional<ApiKey> findById(String id) {
        calls.hit("findById");
        return delegate.findById(id);
    }

    @Override
    public void deleteById(String id) {
        calls.hit("deleteById");
        delegate.deleteById(id);
    }

    @Override
    public void touchLastUsedAt(String id, Instant lastUsedAt) {
        calls.hit("touchLastUsedAt");
        delegate.touchLastUsedAt(id, lastUsedAt);
    }
}
