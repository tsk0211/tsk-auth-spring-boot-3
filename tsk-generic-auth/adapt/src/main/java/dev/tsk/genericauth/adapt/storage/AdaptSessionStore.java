package dev.tsk.genericauth.adapt.storage;

import dev.tsk.auth.core.model.AuthSessionModel;
import dev.tsk.auth.core.port.SessionStore;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * The application's {@link SessionStore}: a decorator that counts every call and hands it to another store (here the
 * JPA one, built by {@link AdaptStorageConfiguration}). Swap the delegate for Redis, DynamoDB or anything else; the
 * library only sees this interface. Every default method of the port is delegated too, so the delegate's
 * refresh-token versions (reuse detection) keep working.
 */
public class AdaptSessionStore implements SessionStore, AdaptCounted {

    private final SessionStore delegate;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptSessionStore(SessionStore delegate) {
        this.delegate = delegate;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public AuthSessionModel save(AuthSessionModel session) {
        calls.hit("save");
        return delegate.save(session);
    }

    @Override
    public AuthSessionModel create(AuthSessionModel session) {
        calls.hit("create");
        return delegate.create(session);
    }

    @Override
    public Optional<AuthSessionModel> findById(String id) {
        calls.hit("findById");
        return delegate.findById(id);
    }

    @Override
    public List<AuthSessionModel> findAllByUserId(String userId) {
        calls.hit("findAllByUserId");
        return delegate.findAllByUserId(userId);
    }

    @Override
    public void revokeAllByUserId(String userId) {
        calls.hit("revokeAllByUserId");
        delegate.revokeAllByUserId(userId);
    }

    @Override
    public void revokeById(String id) {
        calls.hit("revokeById");
        delegate.revokeById(id);
    }

    @Override
    public void revokeAllByUserIdExcept(String userId, String currentSessionId) {
        calls.hit("revokeAllByUserIdExcept");
        delegate.revokeAllByUserIdExcept(userId, currentSessionId);
    }

    @Override
    public void touchLastActiveAt(String sessionId, Instant lastActiveAt) {
        calls.hit("touchLastActiveAt");
        delegate.touchLastActiveAt(sessionId, lastActiveAt);
    }

    @Override
    public void updateGeolocation(String sessionId, String geolocationJson) {
        calls.hit("updateGeolocation");
        delegate.updateGeolocation(sessionId, geolocationJson);
    }

    @Override
    public boolean recordRotation(String sessionId, Instant newExpiresAt, long refreshTtlMs, Instant now) {
        calls.hit("recordRotation");
        return delegate.recordRotation(sessionId, newExpiresAt, refreshTtlMs, now);
    }

    @Override
    public boolean supportsRefreshVersions() {
        return delegate.supportsRefreshVersions();
    }

    @Override
    public boolean advanceRefreshVersion(String sessionId, long presentedVersion) {
        calls.hit("advanceRefreshVersion");
        return delegate.advanceRefreshVersion(sessionId, presentedVersion);
    }

    @Override
    public boolean wasRefreshVersionAdvancedSince(String sessionId, long presentedVersion, Instant since) {
        calls.hit("wasRefreshVersionAdvancedSince");
        return delegate.wasRefreshVersionAdvancedSince(sessionId, presentedVersion, since);
    }
}
