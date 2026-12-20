package dev.tsk.genericauth.it;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * What a person could do at a past moment, rebuilt from the trail's grants and revocations.
 */
class AuditHistoryIT extends AuditSupport {

    @Test
    void Y10_what_a_person_could_do_at_a_past_moment_follows_the_grants_and_revocations() {
        Client owner = owner();
        Client user = Client.newUser("y10");
        String role = newRole(owner, "PROJ_", List.of("data:read"));

        sleep(100);
        Instant beforeGrant = Instant.now();
        sleep(100);
        String relationshipId = assign(owner, user.userId, role).text("id");
        sleep(100);
        Instant whileHeld = Instant.now();
        sleep(100);
        assertThat(owner.call("DELETE", "/v1/auth/admin/users/" + user.userId + "/relationships/" + relationshipId, null).status()).isEqualTo(200);
        sleep(100);
        Instant afterRevoke = Instant.now();

        awaitAudit(owner, "type=ROLE_REMOVED&userId=" + user.userId);
        assertThat(rolesAt(owner, user.userId, beforeGrant)).as("before they were given it").doesNotContain(role);
        assertThat(rolesAt(owner, user.userId, whileHeld)).as("while they held it").contains(role);
        assertThat(rolesAt(owner, user.userId, afterRevoke)).as("after it was taken away").doesNotContain(role);
        assertThat(owner.get("/v1/auth/admin/audit/access?userId=" + user.userId + "&at=soon").status()).isEqualTo(400);

        // and the entries say who gave it, who took it away, and what
        JsonNode grant = awaitAudit(owner, "type=ROLE_ASSIGNED&userId=" + user.userId).get(0);
        assertThat(grant.get("actorId").asText()).isEqualTo(owner.userId);
        assertThat(grant.get("changes").get(0).get("to").asText()).contains(role);
        JsonNode revoke = awaitAudit(owner, "type=ROLE_REMOVED&userId=" + user.userId).get(0);
        assertThat(revoke.get("changes").get(0).get("from").asText()).contains(role);
    }
}
