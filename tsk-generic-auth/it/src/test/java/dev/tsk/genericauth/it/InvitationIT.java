package dev.tsk.genericauth.it;

import org.junit.jupiter.api.Test;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Invitations (auth-mailer): an administrator creates the account and gets a link to hand over; the invitee gets a
 * code by email. Both are needed, so neither a leaked link nor a read mailbox alone opens the account.
 */
class InvitationIT extends StackTest {

    /** The code is on its own line after "choose your password:" (template INVITATION). */
    private static String codeIn(String mail) {
        String after = mail.substring(mail.indexOf("choose your password:") + "choose your password:".length());
        for (String line : after.split("\\R")) {
            if (!line.isBlank()) return line.trim();
        }
        throw new AssertionError("No code in: " + mail);
    }

    private static String tokenOf(String link) {
        return URLDecoder.decode(link.substring(link.indexOf("token=") + 6), StandardCharsets.UTF_8);
    }

    @Test
    void I1_an_invited_person_sets_a_password_with_the_link_and_the_emailed_code_and_signs_in() {
        Client owner = Client.owner();
        String email = Client.uniqueEmail("i1");
        Client.Resp invited = owner.post("/v1/auth/admin/invitations", map("email", email, "name", "Ivy Invitee"));
        assertThat(invited.status()).as(invited.body()).isEqualTo(201);
        String link = invited.text("invitationLink");
        assertThat(link).contains("/auth/accept-invitation?token=");
        assertThat(invited.text("userId")).isNotBlank();

        String code = codeIn(Outbox.email(email, "choose your password"));
        Client invitee = Client.gateway();
        Client.Resp accepted = invitee.anonymous("POST", "/v1/auth/invitations/confirmations",
                map("token", tokenOf(link), "code", code, "password", "ivy-chose-this-9"));
        assertThat(accepted.status()).as(accepted.body()).isEqualTo(200);
        assertThat(accepted.json().get("accepted").asBoolean()).isTrue();

        assertThat(invitee.login(email, "ivy-chose-this-9").status()).isEqualTo(201);
        assertThat(invitee.userId).isEqualTo(invited.text("userId"));
        assertThat(invitee.anonymous("POST", "/v1/auth/invitations/confirmations",
                map("token", tokenOf(link), "code", code, "password", "another-one-77")).status())
                .as("an invitation is used once").isEqualTo(400);
    }

    @Test
    void I2_the_link_without_the_right_code_or_with_a_weak_password_opens_nothing() {
        Client owner = Client.owner();
        String email = Client.uniqueEmail("i2");
        String link = owner.post("/v1/auth/admin/invitations", map("email", email, "name", "Ira")).text("invitationLink");
        String code = codeIn(Outbox.email(email, "choose your password"));
        Client invitee = Client.gateway();

        Client.Resp wrongCode = invitee.anonymous("POST", "/v1/auth/invitations/confirmations",
                map("token", tokenOf(link), "code", "000000".equals(code) ? "111111" : "000000", "password", "ira-chose-this-9"));
        assertThat(wrongCode.status()).isEqualTo(400);
        assertThat(wrongCode.text("error")).isEqualTo("invalid_invitation");

        Client.Resp weak = invitee.anonymous("POST", "/v1/auth/invitations/confirmations",
                map("token", tokenOf(link), "code", code, "password", "Password123"));
        assertThat(weak.status()).isEqualTo(400);
        assertThat(weak.text("error")).isEqualTo("weak_password");
        assertThat(invitee.login(email, "Password123").status()).isEqualTo(401);
    }

    @Test
    void I3_only_someone_who_may_create_users_invites_and_an_existing_email_is_refused() {
        Client user = Client.newUser("i3");
        assertThat(user.post("/v1/auth/admin/invitations", map("email", Client.uniqueEmail("i3x"))).status()).isEqualTo(403);
        Client.Resp taken = Client.owner().post("/v1/auth/admin/invitations", map("email", user.email));
        assertThat(taken.status()).isEqualTo(409);
    }
}
