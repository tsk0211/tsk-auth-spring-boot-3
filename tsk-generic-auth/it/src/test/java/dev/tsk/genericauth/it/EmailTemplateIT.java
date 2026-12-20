package dev.tsk.genericauth.it;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The owner's email wording editor (auth-mailer, {@code /v1/auth/admin/email/templates}). Only the single owner holds
 * the ownership permission, so nobody else can change what the application mails its users.
 */
class EmailTemplateIT extends StackTest {

    @Test
    void T1_the_owner_lists_every_message_and_previews_one_with_sample_data() {
        Client owner = Client.owner();
        Client.Resp list = owner.get("/v1/auth/admin/email/templates");
        assertThat(list.status()).as(list.body()).isEqualTo(200);
        JsonNode rows = list.json();
        assertThat(rows.isArray()).isTrue();
        assertThat(rows.size()).isPositive();

        String key = null;
        for (JsonNode row : rows) {
            if (row.path("hasBuiltIn").asBoolean()) {
                key = row.path("key").asText();
                break;
            }
        }
        assertThat(key).as("a message with built-in wording").isNotNull();

        Client.Resp preview = owner.post("/v1/auth/admin/email/templates/" + key + "/previews", null);
        assertThat(preview.status()).as(preview.body()).isEqualTo(200);
        assertThat(preview.text("subject")).isNotBlank();
        assertThat(preview.text("text")).isNotBlank();
    }

    @Test
    void T2_nobody_but_the_owner_reaches_the_editor_and_an_unknown_message_is_a_404() {
        Client user = Client.newUser("t2");
        assertThat(user.get("/v1/auth/admin/email/templates").status()).isEqualTo(403);
        assertThat(Client.gateway().anonymous("GET", "/v1/auth/admin/email/templates", null).status()).isEqualTo(401);

        Client.Resp unknown = Client.owner().get("/v1/auth/admin/email/templates/NO_SUCH_MESSAGE");
        assertThat(unknown.status()).as(unknown.body()).isEqualTo(404);
    }
}
