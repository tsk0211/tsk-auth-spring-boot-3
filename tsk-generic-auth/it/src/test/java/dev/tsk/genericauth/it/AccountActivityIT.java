package dev.tsk.genericauth.it;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * A person's own account activity (auth-audit, GET /v1/auth/accounts/{id}/activity): what they did, in full, with the
 * address and device; what someone else did to their account, without who or from where; never someone else's.
 */
class AccountActivityIT extends AuditSupport {

    /** The caller's activity, read until {@code done} holds (entries are written in the background). */
    private static JsonNode activity(Client c, Predicate<JsonNode> done) {
        long deadline = System.currentTimeMillis() + 15_000;
        JsonNode items = null;
        while (System.currentTimeMillis() < deadline) {
            Client.Resp r = c.get("/v1/auth/accounts/" + c.userId + "/activity?size=100");
            assertThat(r.status()).as(r.body()).isEqualTo(200);
            items = r.json().get("items");
            if (done.test(items)) break;
            sleep(150);
        }
        return items;
    }

    @Test
    void V1_a_person_sees_their_own_activity_and_nobody_elses() {
        Client user = Client.newUser("y11");
        Client other = Client.newUser("y11o");

        Client.Resp mine = Client.gateway().login(user.email, Client.PASSWORD);   // a second sign-in, from "another device"
        assertThat(mine.status()).isEqualTo(201);

        long deadline = System.currentTimeMillis() + 15_000;
        JsonNode items = null;
        while (System.currentTimeMillis() < deadline) {
            Client.Resp r = user.get("/v1/auth/accounts/" + user.userId + "/activity");
            assertThat(r.status()).as(r.body()).isEqualTo(200);
            items = r.json().get("items");
            if (items.size() >= 2) break;
            sleep(150);
        }
        assertThat(items.size()).isGreaterThanOrEqualTo(2);
        JsonNode first = items.get(0);
        assertThat(first.get("doneBy").asText()).isEqualTo("you");
        assertThat(first.get("at").asText()).isNotBlank();
        assertThat(first.get("action").asText()).isNotBlank();
        assertThat(first.get("ipAddress").asText()).isNotBlank();
        assertThat(first.has("actorId")).as("no internal ids or metadata").isFalse();

        assertThat(user.get("/v1/auth/accounts/" + other.userId + "/activity").status()).as("someone else's").isEqualTo(403);
        assertThat(Client.gateway().get("/v1/auth/accounts/" + user.userId + "/activity").status()).isEqualTo(401);
    }

    @Test
    void V2_my_own_sign_in_shows_the_address_i_came_from() {
        Client user = Client.newUser("v2");
        JsonNode items = activity(user, all -> {
            for (JsonNode i : all) if (user.address.equals(i.path("ipAddress").asText())) return true;
            return false;
        });
        boolean seen = false;
        for (JsonNode i : items) {
            if (user.address.equals(i.path("ipAddress").asText()) && "you".equals(i.get("doneBy").asText())) seen = true;
        }
        assertThat(seen).as("an entry of mine from " + user.address + " in " + items).isTrue();
    }

    @Test
    void V3_what_an_administrator_did_to_my_account_is_shown_without_who_or_from_where() {
        Client owner = owner();
        Client user = Client.newUser("v3");
        assign(owner, user.userId, newRole(owner, "V3_", List.of("data:read")));

        JsonNode items = activity(user, all -> {
            for (JsonNode i : all) if ("someone else".equals(i.get("doneBy").asText())) return true;
            return false;
        });
        JsonNode theirs = null;
        for (JsonNode i : items) if ("someone else".equals(i.get("doneBy").asText())) theirs = i;
        assertThat(theirs).as(String.valueOf(items)).isNotNull();
        assertThat(theirs.has("ipAddress")).isFalse();
        assertThat(theirs.has("device")).isFalse();
        assertThat(theirs.get("action").asText()).isNotBlank();
    }

    @Test
    void V4_an_api_key_cannot_read_the_activity_and_dates_must_be_instants() {
        Client user = Client.newUser("v4");
        String key = user.post("/v1/auth/accounts/" + user.userId + "/apikeys", map("name", "k", "scopes", List.of("*")))
                .text("key");
        Client.Resp byKey = Client.gateway().send("GET", "/v1/auth/accounts/" + user.userId + "/activity", null,
                Map.of("X-API-Key", key));
        assertThat(byKey.status()).isEqualTo(403);
        assertThat(user.get("/v1/auth/accounts/" + user.userId + "/activity?from=yesterday").status()).isEqualTo(400);
        assertThat(user.get("/v1/auth/accounts/" + user.userId + "/activity?from=2020-01-01T00:00:00Z").status())
                .isEqualTo(200);
    }
}
