package dev.tsk.genericauth.it;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The password policy (library defaults: at least 8 characters, two kinds of character, not on the common-passwords
 * list, not containing the account's own name or email) applies wherever a password is chosen: sign-up, change and
 * reset. A refusal says why, with a code per rule that a UI can translate.
 */
class PasswordPolicyIT extends StackTest {

    static final String COMMON = "Password123";

    private static void refused(Client.Resp r, String code) {
        assertThat(r.status()).as(r.body()).isEqualTo(400);
        assertThat(r.body()).contains(code);
    }

    @Test
    void P1_sign_up_refuses_short_simple_and_common_passwords() {
        Client c = Client.gateway();
        String email = Client.uniqueEmail("p1");
        refused(c.signUp(email, "short1", "Pat"), "PASSWORD_TOO_SHORT");
        refused(c.signUp(email, "aaaaaaaaaaaa", "Pat"), "PASSWORD_TOO_SIMPLE");
        refused(c.signUp(email, COMMON, "Pat"), "PASSWORD_TOO_COMMON");
        assertThat(c.signUp(email, "violet-harbor-47", "Pat").status()).as("a fine one").isEqualTo(201);
    }

    @Test
    void P2_changing_the_password_follows_the_same_rules() {
        Client c = Client.newUser("p2");
        String path = "/v1/auth/accounts/" + c.userId + "/password";
        refused(c.call("PUT", path, map("currentPassword", Client.PASSWORD, "newPassword", COMMON)), "PASSWORD_TOO_COMMON");
        assertThat(Client.gateway().login(c.email, Client.PASSWORD).status()).as("still the old one").isEqualTo(201);

        Client.Resp ok = c.call("PUT", path, map("currentPassword", Client.PASSWORD, "newPassword", "copper-lantern-58"));
        assertThat(ok.status()).as(ok.body()).isEqualTo(200);
        assertThat(Client.gateway().login(c.email, "copper-lantern-58").status()).isEqualTo(201);
    }

    @Test
    void P3_a_reset_follows_the_same_rules_and_a_refused_one_leaves_the_link_usable() {
        Client c = Client.newUser("p3");
        assertThat(c.anonymous("POST", "/v1/auth/recoveries", map("email", c.email)).status()).isEqualTo(202);
        String token = Outbox.find(Outbox.TOKEN, Outbox.email(c.email, "reset the password"));

        refused(c.anonymous("POST", "/v1/auth/recoveries/confirmations", map("token", token, "newPassword", COMMON)),
                "PASSWORD_TOO_COMMON");
        Client.Resp ok = c.anonymous("POST", "/v1/auth/recoveries/confirmations",
                map("token", token, "newPassword", "maple-sunrise-93"));
        assertThat(ok.status()).as(ok.body()).isEqualTo(200);
        assertThat(Client.gateway().login(c.email, "maple-sunrise-93").status()).isEqualTo(201);
    }

    /** The rule against the account's own name or email is applied when an invitation is accepted (only there). */
    @Test
    void P4_an_invited_person_cannot_choose_a_password_made_of_their_own_email() {
        String email = Client.uniqueEmail("pw-identity");
        String link = Client.owner().post("/v1/auth/admin/invitations", map("email", email)).text("invitationLink");
        String token = java.net.URLDecoder.decode(link.substring(link.indexOf("token=") + 6), java.nio.charset.StandardCharsets.UTF_8);
        String mail = Outbox.email(email, "choose your password");
        String code = mail.substring(mail.indexOf("choose your password:") + 21).trim().split("\\s+")[0];
        String local = email.substring(0, email.indexOf('@'));

        Client.Resp r = Client.gateway().anonymous("POST", "/v1/auth/invitations/confirmations",
                map("token", token, "code", code, "password", local + "-Z9"));
        assertThat(r.status()).as(r.body()).isEqualTo(400);
        assertThat(r.text("error")).isEqualTo("weak_password");
    }
}
