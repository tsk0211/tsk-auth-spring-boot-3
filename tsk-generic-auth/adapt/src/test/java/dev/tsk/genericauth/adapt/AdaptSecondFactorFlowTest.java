package dev.tsk.genericauth.adapt;

import dev.tsk.genericauth.adapt.crypto.AdaptTotpSecretEncryptor;
import dev.tsk.genericauth.adapt.delivery.AdaptOutbox;
import dev.tsk.genericauth.adapt.delivery.AdaptSmsSender;
import dev.tsk.genericauth.adapt.login.AdaptLoginCodeAuthProvider;
import dev.tsk.genericauth.adapt.login.AdaptLoginCodeBook;
import dev.tsk.genericauth.adapt.login.AdaptPassphraseMfaProvider;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The application's SMS sender delivers the second-factor codes, its own second factor (a passphrase) and its own
 * login method (a one-time code) work end to end over HTTP.
 */
@AdaptDatabaseTest
class AdaptSecondFactorFlowTest {

    @LocalServerPort
    int port;

    @Autowired AdaptOutbox outbox;
    @Autowired AdaptTotpSecretEncryptor secrets;
    @Autowired AdaptPassphraseMfaProvider passphrases;
    @Autowired AdaptLoginCodeAuthProvider codeLogin;
    @Autowired AdaptLoginCodeBook codeBook;

    @Test
    void smsCodesAreSentThroughTheAppsSmsSender() {
        AdaptHttp c = AdaptHttp.newUser(port, "sms");
        String email = emailOf(c);
        String phone = "+1415555" + String.format("%04d", ThreadLocalRandom.current().nextInt(10_000));
        long encrypted = secrets.calls().count("encrypt");

        AdaptHttp.Resp enroll = c.call("POST", "/v1/auth/accounts/" + c.userId + "/factors", Map.of("type", "SMS", "phone", phone));
        assertThat(enroll.status()).as(enroll.body()).isEqualTo(201);
        String factorId = enroll.json().get("factor").get("id").asText();
        AdaptHttp.Resp confirm = c.call("PATCH", "/v1/auth/accounts/" + c.userId + "/factors/" + factorId,
                Map.of("proof", lastSmsCode(phone)));
        assertThat(confirm.status()).as(confirm.body()).isEqualTo(200);
        assertThat(secrets.calls().count("encrypt")).as("backup codes sealed by AdaptTotpSecretEncryptor")
                .isGreaterThan(encrypted);

        long sent = outbox.count(AdaptSmsSender.CHANNEL, phone);
        AdaptHttp fresh = new AdaptHttp(port);
        String loginId = passwordStep(fresh, email);
        AdaptHttp.Resp challenge = fresh.anonymous("POST", "/v1/auth/sessions/" + loginId + "/challenges",
                Map.of("factorId", factorId));
        assertThat(challenge.status()).as(challenge.body()).isEqualTo(200);
        assertThat(outbox.count(AdaptSmsSender.CHANNEL, phone)).isGreaterThan(sent);

        AdaptHttp.Resp done = fresh.submit(loginId, Map.of("type", "SMS", "value", lastSmsCode(phone), "factorId", factorId));
        assertThat(done.status()).as(done.body()).isEqualTo(201);
    }

    @Test
    void theAppsOwnSecondFactorEnrolsAndSignsIn() {
        AdaptHttp c = AdaptHttp.newUser(port, "phrase");
        String email = emailOf(c);
        long verified = passphrases.calls().count("verify");

        AdaptHttp.Resp enroll = c.call("POST", "/v1/auth/accounts/" + c.userId + "/factors",
                Map.of("type", AdaptPassphraseMfaProvider.TYPE, "label", "my passphrase"));
        assertThat(enroll.status()).as(enroll.body()).isEqualTo(201);
        String factorId = enroll.json().get("factor").get("id").asText();
        String passphrase = enroll.json().get("setup").get("passphrase").asText();
        AdaptHttp.Resp confirm = c.call("PATCH", "/v1/auth/accounts/" + c.userId + "/factors/" + factorId,
                Map.of("proof", passphrase));
        assertThat(confirm.status()).as(confirm.body()).isEqualTo(200);

        AdaptHttp fresh = new AdaptHttp(port);
        String loginId = passwordStep(fresh, email);
        AdaptHttp.Resp wrong = fresh.submit(loginId, Map.of("type", AdaptPassphraseMfaProvider.TYPE,
                "value", "not the passphrase", "factorId", factorId));
        assertThat(wrong.status()).as(wrong.body()).isEqualTo(401);
        AdaptHttp.Resp done = fresh.submit(loginId, Map.of("type", AdaptPassphraseMfaProvider.TYPE,
                "value", passphrase, "factorId", factorId));
        assertThat(done.status()).as(done.body()).isEqualTo(201);
        assertThat(passphrases.calls().count("verify")).isGreaterThan(verified);
    }

    @Test
    void theAppsOwnLoginMethodSignsIn() {
        AdaptHttp owner = AdaptHttp.newUser(port, "code");
        String email = emailOf(owner);
        long runs = codeLogin.calls().count("authenticate");

        AdaptHttp c = new AdaptHttp(port);
        String loginId = c.startLogin(email, AdaptLoginCodeAuthProvider.TYPE);
        AdaptHttp.Resp refused = c.submit(loginId, Map.of("value", "00000000"));
        assertThat(refused.status()).as(refused.body()).isEqualTo(401);

        String loginId2 = c.startLogin(email, AdaptLoginCodeAuthProvider.TYPE);
        AdaptHttp.Resp done = c.submit(loginId2, Map.of("value", codeBook.issue(owner.userId)));
        assertThat(done.status()).as(done.body()).isEqualTo(201);
        assertThat(c.userId).isEqualTo(owner.userId);
        assertThat(codeLogin.calls().count("authenticate")).isGreaterThan(runs);
    }

    private static String emailOf(AdaptHttp c) {
        return c.call("GET", "/v1/auth/accounts/" + c.userId, null).text("email");
    }

    private static String passwordStep(AdaptHttp c, String email) {
        String loginId = c.startLogin(email, null);
        AdaptHttp.Resp r = c.submit(loginId, Map.of("value", AdaptHttp.PASSWORD));
        assertThat(r.status()).as(r.body()).isEqualTo(200);
        assertThat(r.text("status")).isEqualTo("mfa");
        return loginId;
    }

    private String lastSmsCode(String phone) {
        String text = outbox.latest(AdaptSmsSender.CHANNEL, phone).orElseThrow().text();
        return text.substring(text.lastIndexOf(' ') + 1);
    }
}
