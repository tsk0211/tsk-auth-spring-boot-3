package dev.tsk.genericauth.adapt.lock;

import dev.tsk.auth.core.lock.AccountUnlock;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;

/**
 * The application's {@link AccountUnlock} (the emailed code that unlocks an account after too many failed sign-ins).
 * It counts each step and hands it to a delegate; an application could route the code through a help desk or an
 * identity check instead. The library's unlock endpoint and the login flow both use this bean.
 */
public class AdaptAccountUnlock implements AccountUnlock, AdaptCounted {

    private final AccountUnlock delegate;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptAccountUnlock(AccountUnlock delegate) {
        this.delegate = delegate;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public void sendCode(String email) {
        calls.hit("sendCode");
        delegate.sendCode(email);
    }

    @Override
    public void sendCodeToUser(String userId) {
        calls.hit("sendCodeToUser");
        delegate.sendCodeToUser(userId);
    }

    @Override
    public boolean confirm(String email, String code) {
        calls.hit("confirm");
        return delegate.confirm(email, code);
    }
}
