package dev.tsk.genericauth.it;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * What the audit trail records (auth-audit): sign-ups, logins and failures, an application's own actions with who, when,
 * to what and from what to what, a person's activity in a period, and that recording costs a request milliseconds.
 * Retention is off by default and the start-up log says so.
 */
class AuditTrailIT extends AuditSupport {

    @Test
    void Y1_sign_up_login_and_a_failed_login_are_in_the_audit_trail() {
        Client owner = owner();
        Client user = Client.newUser("y1");

        // a wrong password for a real account
        Client other = Client.gateway();
        String loginId = other.startLogin(user.email);
        assertThat(other.submitFactor(loginId, map("value", "definitely-not-the-password")).status()).isEqualTo(401);

        JsonNode mine = awaitAudit(owner, "userId=" + user.userId + "&size=100",
                items -> has(items, "USER_CREATED") && has(items, "LOGIN_SUCCESS") && has(items, "LOGIN_FAILURE"));
        assertThat(has(mine, "USER_CREATED")).as("sign-up: " + mine).isTrue();
        assertThat(has(mine, "LOGIN_SUCCESS")).as("login").isTrue();
        assertThat(has(mine, "LOGIN_FAILURE")).as("failed login").isTrue();

        JsonNode failure = awaitAudit(owner, "type=LOGIN_FAILURE&userId=" + user.userId).get(0);
        assertThat(failure.get("success").asBoolean()).isFalse();
        assertThat(failure.get("outcome").asText()).isEqualTo("FAILED");
        assertThat(failure.get("occurredAt").asText()).isNotBlank();
        assertThat(failure.get("id").asText()).isNotBlank();
        assertThat(failure.get("ipAddress").asText()).as("where it came from").isNotBlank();
        assertThat(failure.get("requestId").asText()).as("which request").isNotBlank();
    }

    @Test
    void Y2_only_someone_with_the_audit_permission_can_read_it_and_reading_is_audited() {
        Client owner = owner();
        Client user = Client.newUser("y2");

        assertThat(user.get("/v1/auth/admin/audit").status()).as("a normal user").isIn(401, 403);
        assertThat(Client.gateway().get("/v1/auth/admin/audit").status()).as("nobody signed in").isIn(401, 403);

        audit(owner, "type=LOGIN_SUCCESS&size=1");
        JsonNode views = awaitAudit(owner, "type=AUDIT_VIEWED&size=5");
        assertThat(views).as("reading the trail is itself recorded").isNotEmpty();
        assertThat(owner.get("/v1/auth/admin/audit?type=NOT_AN_EVENT").status()).isEqualTo(400);
        assertThat(owner.get("/v1/auth/admin/audit?from=yesterday").status()).isEqualTo(400);
        assertThat(owner.get("/v1/auth/admin/audit?outcome=maybe").status()).isEqualTo(400);
    }

    @Test
    void Y5_an_applications_actions_are_recorded_with_who_when_to_what_and_from_what_to_what() {
        Client owner = owner();
        Client user = Client.newUser("y5");
        Client member = Client.newUser("y5m");

        Client.Resp created = user.post("/app/workspaces", map("name", "Alpha"));
        assertThat(created.status()).as(created.body()).isEqualTo(201);
        String ws = created.text("id");
        assertThat(user.call("PUT", "/app/workspaces/" + ws, map("name", "Beta")).status()).isEqualTo(200);
        assertThat(user.post("/app/workspaces/" + ws + "/members", map("userId", member.userId)).status()).isEqualTo(200);
        assertThat(user.call("DELETE", "/app/workspaces/" + ws + "/members/" + member.userId, null).status()).isEqualTo(200);
        assertThat(user.get("/app/workspaces/" + ws).status()).as("a read").isEqualTo(200);

        // everything that happened inside this workspace, newest first
        JsonNode inWorkspace = awaitAudit(owner, "scope=" + ws + "&size=50", items -> items.size() >= 3);
        assertThat(actions(inWorkspace)).containsExactlyInAnyOrder("workspace.rename", "workspace.member.add", "workspace.member.remove");

        JsonNode rename = awaitAudit(owner, "action=workspace.rename&scope=" + ws).get(0);
        assertThat(rename.get("actorId").asText()).isEqualTo(user.userId);
        assertThat(rename.get("subjectType").asText()).isEqualTo("workspace");
        assertThat(rename.get("subjectId").asText()).isEqualTo(ws);
        assertThat(rename.get("outcome").asText()).isEqualTo("SUCCESS");
        assertThat(rename.get("changes").get(0).get("field").asText()).isEqualTo("name");
        assertThat(rename.get("changes").get(0).get("from").asText()).isEqualTo("Alpha");
        assertThat(rename.get("changes").get(0).get("to").asText()).isEqualTo("Beta");
        assertThat(rename.get("ipAddress").asText()).isNotBlank();
        assertThat(rename.get("occurredAt").asText()).isNotBlank();

        // "who removed that person from the workspace, and when"
        JsonNode removal = audit(owner, "action=workspace.member.remove&scope=" + ws).get(0);
        assertThat(removal.get("actorId").asText()).isEqualTo(user.userId);
        assertThat(removal.get("subjectId").asText()).isEqualTo(member.userId);

        // the secured endpoint with no annotation at all was recorded by default; an explicit entry is not repeated; a read is not recorded
        JsonNode byUser = awaitAudit(owner, "actor=" + user.userId + "&type=ACTION&size=100", items -> actions(items).contains("POST /app/workspaces"));
        assertThat(actions(byUser)).contains("POST /app/workspaces")
                .doesNotContain("PUT /app/workspaces/{id}", "GET /app/workspaces/{id}", "POST /app/workspaces/{id}/members");
        assertThat(actions(byUser).stream().filter("workspace.rename"::equals).count()).as("one entry for the rename, not two").isEqualTo(1);
    }

    @Test
    void Y6_a_persons_whole_activity_in_a_period_by_actor_by_subject_or_both() {
        Client owner = owner();
        Client target = Client.newUser("y6t");
        Instant before = Instant.now().minusSeconds(60);

        assertThat(owner.call("PUT", "/v1/auth/admin/users/" + target.userId + "/status", map("status", "SUSPENDED")).status()).isEqualTo(200);

        String window = "&from=" + enc(before.toString()) + "&to=" + enc(Instant.now().plusSeconds(60).toString());
        // done to them: the suspension; done by them: not that; done by the owner: that; either way: that and their own sign-up
        assertThat(actions(personal(owner, target.userId, "subject", window, "user.suspended"))).contains("user.suspended");
        assertThat(actions(personal(owner, target.userId, "actor", window, "user.created"))).as("they suspended nobody").doesNotContain("user.suspended");
        assertThat(actions(personal(owner, owner.userId, "actor", window, "user.suspended"))).as("the owner did it").contains("user.suspended");
        assertThat(actions(personal(owner, target.userId, "any", window, "user.suspended"))).contains("user.suspended", "user.created");
        assertThat(owner.get("/v1/auth/admin/audit/users/" + target.userId + "?as=nobody").status()).isEqualTo(400);

        JsonNode suspension = awaitAudit(owner, "userId=" + target.userId + "&type=USER_SUSPENDED").get(0);
        assertThat(suspension.get("actorId").asText()).as("who suspended").isEqualTo(owner.userId);
        assertThat(suspension.get("subjectId").asText()).as("who was suspended").isEqualTo(target.userId);
        assertThat(suspension.get("changes").get(0).get("from").asText()).isEqualTo("ACTIVE");
        assertThat(suspension.get("changes").get(0).get("to").asText()).isEqualTo("SUSPENDED");
    }

    @Test
    void Y12_auditing_a_request_adds_milliseconds_not_a_database_write_to_it() {
        Client user = Client.newUser("y12");
        String ws = user.post("/app/workspaces", map("name", "Speed")).text("id");

        // the same endpoint family: a read that is not audited, and a rename that is (an @Audited entry plus the explicit one)
        int rounds = 40;
        for (int i = 0; i < 10; i++) {   // warm up
            user.get("/app/workspaces/" + ws);
            user.call("PUT", "/app/workspaces/" + ws, map("name", "N" + i));
        }
        List<Long> plain = new ArrayList<>();
        List<Long> audited = new ArrayList<>();
        for (int i = 0; i < rounds; i++) {
            long t0 = System.nanoTime();
            assertThat(user.get("/app/workspaces/" + ws).status()).isEqualTo(200);
            plain.add(System.nanoTime() - t0);
            long t1 = System.nanoTime();
            assertThat(user.call("PUT", "/app/workspaces/" + ws, map("name", "Name" + i)).status()).isEqualTo(200);
            audited.add(System.nanoTime() - t1);
        }
        Collections.sort(plain);
        Collections.sort(audited);
        double plainMedianMs = plain.get(rounds / 2) / 1_000_000.0;
        double auditedMedianMs = audited.get(rounds / 2) / 1_000_000.0;
        System.out.printf("audit overhead: median unaudited read %.2f ms, median audited write %.2f ms%n", plainMedianMs, auditedMedianMs);

        // the written one also parses a body and edits state, so this is an upper bound on what auditing costs
        assertThat(auditedMedianMs - plainMedianMs).as("median extra time of an audited request, ms").isLessThan(10.0);
    }

    @Test
    void Y13_retention_is_off_by_default_and_the_start_up_log_warns_about_it() throws Exception {
        String log = java.nio.file.Files.readString(java.nio.file.Path.of("target", "it-logs", "auth.log"));

        assertThat(log).contains("Audit retention is OFF").contains("tsk.auth.audit.retention.enabled=true");
        assertThat(log).as("the AUDITOR role was created by the audit module").contains("Created the AUDITOR role");
    }
}
