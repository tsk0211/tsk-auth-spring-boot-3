package dev.tsk.genericauth.adapt.crypto;

import dev.tsk.auth.core.port.CookieEncryptor;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;

/** The application's {@link CookieEncryptor} (the refresh cookie): counts calls and hands them to a delegate. */
public class AdaptCookieEncryptor implements CookieEncryptor, AdaptCounted {

    private final CookieEncryptor delegate;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptCookieEncryptor(CookieEncryptor delegate) {
        this.delegate = delegate;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public String encrypt(String plaintext) {
        calls.hit("encrypt");
        return delegate.encrypt(plaintext);
    }

    @Override
    public String decrypt(String cookieValue) {
        calls.hit("decrypt");
        return delegate.decrypt(cookieValue);
    }
}
