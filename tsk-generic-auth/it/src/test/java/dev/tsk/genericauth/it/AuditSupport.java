package dev.tsk.genericauth.it;

import com.fasterxml.jackson.databind.JsonNode;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.function.Predicate;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Shared helpers of the audit tests (AuditTrailIT, AuditAccessIT, AuditHistoryIT). The audit trail runs against the real
 * stack (real PostgreSQL, so the audit migrations and the JDBC store run for real). Entries are written by a background
 * thread, so reads wait for them to appear.
 */
abstract class AuditSupport extends StackTest {

    /** The shared owner sign-in ({@link Client#owner()}): the owner may hold only so many sessions at once. */
    static Client owner() {
        return Client.owner();
    }

    static String enc(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    static JsonNode audit(Client reader, String query) {
        Client.Resp r = reader.get("/v1/auth/admin/audit?" + query);
        assertThat(r.status()).as(r.body()).isEqualTo(200);
        return r.json().get("items");
    }

    /** Reads the trail until {@code done} is satisfied (the writer is asynchronous), then returns what it saw. */
    static JsonNode awaitAudit(Client reader, String query, Predicate<JsonNode> done) {
        long deadline = System.currentTimeMillis() + 15_000;
        JsonNode items = audit(reader, query);
        while (!done.test(items) && System.currentTimeMillis() < deadline) {
            sleep(150);
            items = audit(reader, query);
        }
        return items;
    }

    static JsonNode awaitAudit(Client reader, String query) {
        return awaitAudit(reader, query, items -> !items.isEmpty());
    }

    static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    static boolean has(JsonNode items, String type) {
        for (JsonNode item : items) if (type.equals(item.get("type").asText())) return true;
        return false;
    }

    static List<String> actions(JsonNode items) {
        List<String> out = new ArrayList<>();
        for (JsonNode item : items) out.add(item.path("action").asText());
        return out;
    }

    static String newRole(Client owner, String prefix, List<String> permissions) {
        String role = prefix + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
        assertThat(owner.post("/v1/auth/admin/roles", map("name", role, "permissions", permissions)).status()).isEqualTo(200);
        return role;
    }

    static Client.Resp assign(Client owner, String userId, String role) {
        Client.Resp r = owner.post("/v1/auth/admin/users/" + userId + "/relationships", map("role", role));
        assertThat(r.status()).as(r.body()).isEqualTo(200);
        return r;
    }

    /** What the trail holds about one person in a window (as the one who acted, the one acted on, or either), once {@code expected} is in it. */
    static JsonNode personal(Client reader, String userId, String as, String window, String expected) {
        long deadline = System.currentTimeMillis() + 15_000;
        JsonNode items;
        while (true) {
            Client.Resp r = reader.get("/v1/auth/admin/audit/users/" + userId + "?as=" + as + "&size=100" + window);
            assertThat(r.status()).as(r.body()).isEqualTo(200);
            items = r.json().get("items");
            if (expected == null || actions(items).contains(expected) || System.currentTimeMillis() > deadline) return items;
            sleep(150);
        }
    }

    static List<String> rolesAt(Client reader, String userId, Instant at) {
        Client.Resp r = reader.get("/v1/auth/admin/audit/access?userId=" + userId + "&at=" + enc(at.toString()));
        assertThat(r.status()).as(r.body()).isEqualTo(200);
        List<String> roles = new ArrayList<>();
        for (JsonNode role : r.json().get("roles")) roles.add(role.get("role").asText());
        return roles;
    }
}
