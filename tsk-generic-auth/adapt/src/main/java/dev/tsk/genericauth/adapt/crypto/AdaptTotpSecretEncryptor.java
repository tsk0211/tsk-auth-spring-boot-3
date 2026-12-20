package dev.tsk.genericauth.adapt.crypto;

import dev.tsk.auth.core.port.TotpSecretEncryptor;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;

/**
 * The application's {@link TotpSecretEncryptor}: protects second-factor secrets and backup codes at rest. Counts calls
 * and hands them to a delegate; a real one could call a KMS.
 */
public class AdaptTotpSecretEncryptor implements TotpSecretEncryptor, AdaptCounted {

    private final TotpSecretEncryptor delegate;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptTotpSecretEncryptor(TotpSecretEncryptor delegate) {
        this.delegate = delegate;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public String encrypt(String rawBase32Secret) {
        calls.hit("encrypt");
        return delegate.encrypt(rawBase32Secret);
    }

    @Override
    public String decrypt(String encryptedSecret) {
        calls.hit("decrypt");
        return delegate.decrypt(encryptedSecret);
    }
}
