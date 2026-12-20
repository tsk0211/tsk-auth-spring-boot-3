package dev.tsk.genericauth.adapt.login;

import dev.tsk.auth.core.model.BaseUser;
import dev.tsk.auth.core.model.Factor;
import dev.tsk.auth.core.provider.MfaProvider;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;

/**
 * A second factor of the application's own: a passphrase shown once at enrolment (think of a printed card kept in a
 * wallet). Only a salted hash is stored on the factor. Registering the bean adds the type {@value #TYPE} to the
 * library's factor service, its enrolment endpoints and its login flow.
 */
@Component
public class AdaptPassphraseMfaProvider implements MfaProvider, AdaptCounted {

    public static final String TYPE = "ADAPT_PASSPHRASE";
    private static final String SALT = "salt";
    private static final String HASH = "hash";

    private final SecureRandom random = new SecureRandom();
    private final AdaptCalls calls = new AdaptCalls();

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public String mfaType() {
        return TYPE;
    }

    @Override
    public Map<String, Object> beginEnrollment(BaseUser user, Factor factor, Map<String, String> request) {
        calls.hit("beginEnrollment");
        byte[] secret = new byte[12];
        random.nextBytes(secret);
        String passphrase = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
        byte[] salt = new byte[16];
        random.nextBytes(salt);
        String saltHex = HexFormat.of().formatHex(salt);
        factor.data(SALT, saltHex).data(HASH, hash(saltHex, passphrase));
        return Map.of("passphrase", passphrase, "hint", "Shown once. Keep it somewhere safe.");
    }

    @Override
    public boolean confirmEnrollment(BaseUser user, Factor factor, String proof) {
        calls.hit("confirmEnrollment");
        return matches(factor, proof);
    }

    @Override
    public boolean verify(BaseUser user, Factor factor, String code, String stateId) {
        calls.hit("verify");
        return matches(factor, code);
    }

    private static boolean matches(Factor factor, String candidate) {
        String salt = factor.data(SALT);
        String stored = factor.data(HASH);
        if (salt == null || stored == null || candidate == null) return false;
        return MessageDigest.isEqual(stored.getBytes(StandardCharsets.US_ASCII),
                hash(salt, candidate.trim()).getBytes(StandardCharsets.US_ASCII));
    }

    private static String hash(String salt, String value) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            sha.update(salt.getBytes(StandardCharsets.US_ASCII));
            return HexFormat.of().formatHex(sha.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is missing from this JVM", e);
        }
    }
}
