package dev.tsk.genericauth.adapt.crypto;

import dev.tsk.auth.autoconfigure.crypto.KeyGenerationService;
import dev.tsk.auth.autoconfigure.crypto.MasterSecretEncryptor;
import dev.tsk.auth.core.port.KeyProvider;
import dev.tsk.auth.core.port.SigningKeyStore;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;

import java.security.PrivateKey;
import java.security.PublicKey;
import java.util.Map;
import javax.crypto.SecretKey;

/**
 * The application's {@link KeyProvider}: the keys that sign tokens and encrypt cookies. Each lookup is counted, then
 * answered by the library's key service.
 *
 * <p>It extends the library's {@code KeyGenerationService} instead of implementing {@link KeyProvider} alone because
 * the cookie encryptor and the JWKS endpoint ask for that class, not for the port (finding A4 in README.md). A key
 * held entirely elsewhere (a KMS, an HSM) therefore cannot be plugged in by implementing the port alone.
 */
public class AdaptKeyProvider extends KeyGenerationService implements AdaptCounted {

    private final AdaptCalls calls = new AdaptCalls();

    public AdaptKeyProvider(SigningKeyStore keyStore, MasterSecretEncryptor encryptor) {
        super(keyStore, encryptor);
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public String activeKidFor(String keyType) {
        calls.hit("activeKidFor");
        return super.activeKidFor(keyType);
    }

    @Override
    public PrivateKey privateKeyFor(String kid) {
        calls.hit("privateKeyFor");
        return super.privateKeyFor(kid);
    }

    @Override
    public PublicKey publicKeyFor(String kid) {
        calls.hit("publicKeyFor");
        return super.publicKeyFor(kid);
    }

    @Override
    public SecretKey aesKeyFor(String kid) {
        calls.hit("aesKeyFor");
        return super.aesKeyFor(kid);
    }

    @Override
    public Map<String, PublicKey> allPublicKeysFor(String keyType) {
        calls.hit("allPublicKeysFor");
        return super.allPublicKeysFor(keyType);
    }
}
