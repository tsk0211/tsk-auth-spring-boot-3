package dev.tsk.genericauth.adapt.crypto;

import dev.tsk.auth.autoconfigure.crypto.AesGcmCookieEncryptor;
import dev.tsk.auth.autoconfigure.crypto.MasterSecretEncryptor;
import dev.tsk.auth.autoconfigure.crypto.MasterSecretTotpEncryptor;
import dev.tsk.auth.core.port.SigningKeyStore;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Crypto: the key provider, the cookie encryptor and the second-factor secret encryptor. The library's
 * {@code MasterSecretEncryptor} (the master secret) is reused; everything above it is the application's.
 */
@Configuration(proxyBeanMethods = false)
public class AdaptCryptoConfiguration {

    @Bean
    public AdaptKeyProvider adaptKeyProvider(SigningKeyStore keys, MasterSecretEncryptor masterSecret) {
        AdaptKeyProvider provider = new AdaptKeyProvider(keys, masterSecret);
        provider.initialize();   // creates the signing and cookie keys on first start, as the library's bean does
        return provider;
    }

    @Bean
    public AdaptCookieEncryptor adaptCookieEncryptor(AdaptKeyProvider keys) {
        return new AdaptCookieEncryptor(new AesGcmCookieEncryptor(keys));
    }

    @Bean
    public AdaptTotpSecretEncryptor adaptTotpSecretEncryptor(MasterSecretEncryptor masterSecret) {
        return new AdaptTotpSecretEncryptor(new MasterSecretTotpEncryptor(masterSecret));
    }
}
