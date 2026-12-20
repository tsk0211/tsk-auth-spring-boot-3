package dev.tsk.genericauth.it;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Sign-in with a passkey alone (tsk.auth.providers.mfa.webauthn.passkey-login.enabled=true): no email typed, the
 * browser offers the passkeys it holds for this site. A test cannot hold a real authenticator, so this proves the
 * server side: the challenge is issued, and an assertion that no registered key signed is refused like a wrong password.
 */
class PasskeyLoginIT extends StackTest {

    @Test
    void W1_a_passkey_login_starts_with_a_challenge_and_no_identifier() {
        Client.Resp start = Client.gateway().anonymous("POST", "/v1/auth/sessions/passkeys", null);
        assertThat(start.status()).as(start.body()).isEqualTo(201);
        assertThat(start.text("id")).isNotBlank();
        assertThat(start.text("status")).isEqualTo("pending");
        assertThat(start.text("next")).isEqualTo("PASSKEY");
        JsonNode challenge = start.json().get("challenge");
        assertThat(challenge).as(start.body()).isNotNull();
        assertThat(challenge.toString()).contains("challenge");
    }

    @Test
    void W2_an_assertion_from_an_unknown_key_is_refused_like_a_wrong_password() {
        Client browser = Client.gateway();
        String id = browser.anonymous("POST", "/v1/auth/sessions/passkeys", null).text("id");
        Client.Resp r = browser.submitFactor(id, map("type", "PASSKEY", "value", "{\"id\":\"AAAA\",\"rawId\":\"AAAA\","
                + "\"type\":\"public-key\",\"response\":{\"clientDataJSON\":\"e30\",\"authenticatorData\":\"AAAA\","
                + "\"signature\":\"AAAA\",\"userHandle\":\"AAAA\"}}"));
        assertThat(r.status()).as(r.body()).isEqualTo(401);
        assertThat(r.body()).doesNotContain("Exception");
    }
}
