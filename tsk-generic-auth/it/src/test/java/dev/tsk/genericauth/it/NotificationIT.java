package dev.tsk.genericauth.it;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.function.Predicate;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * In-app notifications (auth-notifications, on by default, stored in PostgreSQL): what happened to my account, which
 * emails I want, and a one-click opt-out from the non-critical ones.
 */
class NotificationIT extends StackTest {

    /** Notifications are stored off the request thread, so the list is polled until it fits. */
    private static JsonNode notifications(Client c, String query, Predicate<JsonNode> until) {
        long deadline = System.currentTimeMillis() + 10_000;
        JsonNode body = c.get("/v1/auth/notifications" + query).json();
        while (!until.test(body) && System.currentTimeMillis() < deadline) {
            sleep();
            body = c.get("/v1/auth/notifications" + query).json();
        }
        return body;
    }

    private static boolean hasType(JsonNode body, String type) {
        for (JsonNode n : body.get("notifications")) {
            if (type.equals(n.get("eventType").asText())) return true;
        }
        return false;
    }

    @Test
    void N1_account_events_become_notifications_that_can_be_marked_read_one_by_one_or_all_at_once() {
        Client c = Client.newUser("n1");
        c.post("/v1/auth/accounts/" + c.userId + "/apikeys", map("name", "ci", "scopes", List.of("data:read")));

        JsonNode unread = notifications(c, "?read=false", b -> hasType(b, "USER_CREATED") && hasType(b, "API_KEY_CREATED"));
        assertThat(hasType(unread, "USER_CREATED")).as(unread.toString()).isTrue();
        assertThat(hasType(unread, "API_KEY_CREATED")).as(unread.toString()).isTrue();
        long before = unread.get("unreadCount").asLong();
        assertThat(before).isGreaterThanOrEqualTo(2);
        JsonNode first = unread.get("notifications").get(0);
        assertThat(first.get("message").asText()).isNotBlank();
        assertThat(first.get("severity").asText()).isIn("LOW", "MEDIUM", "CRITICAL");

        String id = first.get("id").asText();
        assertThat(c.call("PATCH", "/v1/auth/notifications/" + id, map("read", true)).status()).isEqualTo(200);
        assertThat(c.get("/v1/auth/notifications").json().get("unreadCount").asLong()).isEqualTo(before - 1);
        assertThat(c.call("PATCH", "/v1/auth/notifications/" + id, map("read", false)).status())
                .as("a notification cannot be made unread").isEqualTo(422);

        Client.Resp all = c.call("PATCH", "/v1/auth/notifications?state=unread", map("read", true));
        assertThat(all.status()).isEqualTo(200);
        assertThat(all.json().get("count").asLong()).isEqualTo(before - 1);
        assertThat(c.get("/v1/auth/notifications").json().get("unreadCount").asLong()).isZero();
        assertThat(c.get("/v1/auth/notifications?read=true").json().get("notifications").size()).isGreaterThanOrEqualTo(2);
    }

    @Test
    void N2_nobody_reads_or_marks_someone_elses_notifications() {
        Client ana = Client.newUser("n2a");
        Client ben = Client.newUser("n2b");
        String anasId = notifications(ana, "", b -> b.get("notifications").size() > 0)
                .get("notifications").get(0).get("id").asText();

        assertThat(ben.call("PATCH", "/v1/auth/notifications/" + anasId, map("read", true)).status()).isEqualTo(404);
        for (JsonNode n : ben.get("/v1/auth/notifications").json().get("notifications")) {
            assertThat(n.get("id").asText()).isNotEqualTo(anasId);
        }
        assertThat(Client.gateway().anonymous("GET", "/v1/auth/notifications", null).status()).isEqualTo(401);
    }

    @Test
    void N3_email_preferences_can_be_raised_and_reset_and_critical_mail_is_always_sent() {
        Client c = Client.newUser("n3");
        JsonNode start = c.get("/v1/auth/notifications/preferences").json();
        assertThat(start.get("usingDefault").asBoolean()).isTrue();
        assertThat(start.get("criticalAlwaysEmailed").asBoolean()).isTrue();

        JsonNode raised = c.call("PUT", "/v1/auth/notifications/preferences", map("emailMinSeverity", "CRITICAL")).json();
        assertThat(raised.get("emailMinSeverity").asText()).isEqualTo("CRITICAL");
        assertThat(raised.get("usingDefault").asBoolean()).isFalse();

        assertThat(c.call("PUT", "/v1/auth/notifications/preferences", map("emailMinSeverity", "LOUD")).status())
                .isEqualTo(400);

        JsonNode reset = c.call("DELETE", "/v1/auth/notifications/preferences", null).json();
        assertThat(reset.get("usingDefault").asBoolean()).isTrue();
        assertThat(reset.get("emailMinSeverity").asText()).isEqualTo(start.get("defaultEmailMinSeverity").asText());
    }

    @Test
    void N4_the_opt_out_link_in_an_email_stops_non_critical_mail_without_signing_in() {
        Client c = Client.newUser("n4");
        String verify = Outbox.find(Outbox.TOKEN, Outbox.email(c.email, "confirm your email"));
        assertThat(c.anonymous("POST", "/v1/auth/verifications/confirmations", map("token", verify)).status()).isEqualTo(200);

        String mail = Outbox.email(c.email, "Unsubscribe from these emails");
        assertThat(mail).contains("/unsubscribe?token=");
        String token = URLDecoder.decode(Outbox.find(Outbox.TOKEN, mail.substring(mail.indexOf("Unsubscribe from"))),
                StandardCharsets.UTF_8);

        Client.Resp out = Client.gateway().anonymous("POST", "/v1/auth/notifications/optouts", map("token", token));
        assertThat(out.status()).as(out.body()).isEqualTo(200);
        assertThat(out.json().get("unsubscribed").asBoolean()).isTrue();
        assertThat(c.get("/v1/auth/notifications/preferences").json().get("emailMinSeverity").asText()).isEqualTo("CRITICAL");

        Client.Resp forged = Client.gateway().anonymous("POST", "/v1/auth/notifications/optouts", map("token", token + "x"));
        assertThat(forged.status()).isEqualTo(400);
    }

    private static void sleep() {
        try {
            Thread.sleep(300);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
