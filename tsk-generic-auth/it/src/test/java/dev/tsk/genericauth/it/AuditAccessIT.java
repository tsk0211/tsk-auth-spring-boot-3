package dev.tsk.genericauth.it;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Who may do what, and the trail of refusals: you may only act on someone whose access you strictly exceed, nobody
 * touches the owner through the API, the AUDITOR role reads and exports everything and changes nothing, and an admin
 * reads the trail but cannot take a copy away.
 */
class AuditAccessIT extends AuditSupport {

    @Test
    void Y3_you_cannot_delete_someone_of_equal_access_and_the_refusal_is_audited() {
        Client owner = owner();
        Client first = Client.newUser("y3a");
        Client second = Client.newUser("y3b");
        Client ordinary = Client.newUser("y3c");

        // a "project manager": may look users up and delete them, nothing more than that
        String role = newRole(owner, "PM_", List.of("identity:user-read", "identity:user-delete"));
        assign(owner, first.userId, role);
        assign(owner, second.userId, role);
        // the new role is in the token from the next sign-in
        assertThat(first.login(first.email, Client.PASSWORD).status()).isEqualTo(201);
        assertThat(second.login(second.email, Client.PASSWORD).status()).isEqualTo(201);

        // equal access: refused, nothing deleted
        Client.Resp refused = first.call("DELETE", "/v1/auth/admin/users/" + second.userId, null);
        assertThat(refused.status()).as(refused.body()).isEqualTo(403);
        assertThat(refused.text("message")).contains("equal to or greater");
        assertThat(Client.gateway().login(second.email, Client.PASSWORD).status()).as("the other manager can still sign in").isEqualTo(201);

        // the refusal is on the record: who tried, what, and on whom
        JsonNode denied = awaitAudit(owner, "type=ADMIN_ACTION_DENIED&userId=" + second.userId);
        assertThat(denied.get(0).get("metadata").get("action").asText()).isEqualTo("deleteUser");
        assertThat(denied.get(0).get("metadata").get("by").asText()).isEqualTo(first.userId);
        assertThat(denied.get(0).get("actorId").asText()).as("the one who tried").isEqualTo(first.userId);
        assertThat(denied.get(0).get("subjectId").asText()).as("the one it was tried on").isEqualTo(second.userId);
        assertThat(denied.get(0).get("outcome").asText()).isEqualTo("DENIED");

        // a manager may still delete an ordinary user: they hold everything that user has, and more
        Client.Resp ok = first.call("DELETE", "/v1/auth/admin/users/" + ordinary.userId, null);
        assertThat(ok.status()).as(ok.body()).isEqualTo(200);
        JsonNode deleted = awaitAudit(owner, "type=USER_DELETED&userId=" + ordinary.userId);
        assertThat(deleted.get(0).get("actorId").asText()).isEqualTo(first.userId);
        assertThat(deleted.get(0).get("changes").get(0).get("to").asText()).isEqualTo("DELETED");

        // the owner is above both managers
        assertThat(owner.call("DELETE", "/v1/auth/admin/users/" + second.userId, null).status()).isEqualTo(200);
        assertThat(Client.gateway().login(second.email, Client.PASSWORD).status()).as("deleted").isIn(401, 403);
    }

    @Test
    void Y4_the_owner_cannot_be_touched_through_the_api_by_anyone() {
        Client owner = owner();
        Client user = Client.newUser("y4");
        String ownerId = owner.userId;

        assertThat(owner.call("DELETE", "/v1/auth/admin/users/" + ownerId, null).status()).as("not even themselves").isEqualTo(403);
        assertThat(awaitAudit(owner, "type=ADMIN_ACTION_DENIED&userId=" + ownerId)).isNotEmpty();
        assertThat(user.call("DELETE", "/v1/auth/admin/users/" + ownerId, null).status()).isIn(401, 403);
    }

    @Test
    void Y7_an_auditor_can_read_and_export_everything_and_change_nothing() {
        Client owner = owner();
        Client auditor = Client.newUser("y7aud");
        Client user = Client.newUser("y7u");
        Client worker = Client.newUser("y7w");

        assign(owner, auditor.userId, "AUDITOR");
        assertThat(auditor.login(auditor.email, Client.PASSWORD).status()).isEqualTo(201);

        // something to find: a workspace renamed by the worker
        String ws = worker.post("/app/workspaces", map("name", "Before")).text("id");
        assertThat(worker.call("PUT", "/app/workspaces/" + ws, map("name", "After")).status()).isEqualTo(200);
        awaitAudit(auditor, "action=workspace.rename&scope=" + ws);

        // read
        assertThat(auditor.get("/v1/auth/admin/audit?size=1").status()).isEqualTo(200);
        // export: the same search as a file, with the change spelled out
        Client.Resp csv = auditor.get("/v1/auth/admin/audit/export?format=csv&actor=" + worker.userId);
        assertThat(csv.status()).as(csv.body()).isEqualTo(200);
        assertThat(csv.headers().firstValue("Content-Disposition").orElse("")).contains("attachment").contains(".csv");
        List<String> lines = csv.body().lines().toList();
        assertThat(lines.get(0)).startsWith("id,occurredAt,type,action,outcome,actorId");
        assertThat(lines).anyMatch(l -> l.contains("workspace.rename") && l.contains("name: Before -> After") && l.contains(worker.userId));

        Client.Resp nd = auditor.get("/v1/auth/admin/audit/export?format=ndjson&scope=" + ws);
        assertThat(nd.status()).isEqualTo(200);
        assertThat(nd.body().lines().filter(l -> !l.isBlank()).count()).isGreaterThanOrEqualTo(1);
        assertThat(nd.json().get("action").asText()).isEqualTo("workspace.rename");

        // change nothing: no deleting, suspending, granting or defining roles
        assertThat(auditor.call("DELETE", "/v1/auth/admin/users/" + user.userId, null).status()).isEqualTo(403);
        assertThat(auditor.post("/v1/auth/admin/users/" + user.userId + "/relationships", map("role", "ADMIN")).status()).isEqualTo(403);
        assertThat(auditor.post("/v1/auth/admin/roles", map("name", "SNEAKY", "permissions", List.of("identity:user-read"))).status()).isEqualTo(403);

        // the export itself is on the record: who took a copy, with which filters, and how many rows
        JsonNode exports = awaitAudit(owner, "type=AUDIT_EXPORTED&userId=" + auditor.userId + "&size=20",
                items -> items.size() >= 4);   // two exports, each recorded when it starts and when it ends
        assertThat(exports.size()).isGreaterThanOrEqualTo(4);
        boolean finishedWithRows = false;
        for (JsonNode e : exports) finishedWithRows |= "finished".equals(e.path("metadata").path("phase").asText()) && e.path("metadata").has("rows");
        assertThat(finishedWithRows).isTrue();
    }

    @Test
    void Y8_an_admin_can_read_the_trail_but_cannot_take_a_copy_away() {
        Client owner = owner();
        Client admin = Client.newUser("y8a");
        assign(owner, admin.userId, "ADMIN");
        assertThat(admin.login(admin.email, Client.PASSWORD).status()).isEqualTo(201);

        assertThat(admin.get("/v1/auth/admin/audit?size=1").status()).isEqualTo(200);
        Client.Resp export = admin.get("/v1/auth/admin/audit/export");
        assertThat(export.status()).as("export is a separate permission").isEqualTo(403);
        Client someone = Client.newUser("y8s");
        assertThat(admin.post("/v1/auth/admin/users/" + someone.userId + "/relationships", map("role", "AUDITOR")).status())
                .as("an ADMIN cannot hand out a power it does not hold").isEqualTo(403);
        assertThat(awaitAudit(owner, "type=ACCESS_DENIED&userId=" + admin.userId)).isNotEmpty();
    }

    @Test
    void Y9_peers_cannot_suspend_or_deny_each_other_but_the_owner_can_act_on_them() {
        Client owner = owner();
        Client a = Client.newUser("y9a");
        Client b = Client.newUser("y9b");
        assign(owner, a.userId, "ADMIN");
        assign(owner, b.userId, "ADMIN");
        assertThat(a.login(a.email, Client.PASSWORD).status()).isEqualTo(201);

        Client.Resp suspend = a.call("PUT", "/v1/auth/admin/users/" + b.userId + "/status", map("status", "SUSPENDED"));
        assertThat(suspend.status()).as(suspend.body()).isEqualTo(403);
        assertThat(suspend.text("message")).contains("equal to or greater");
        Client.Resp deny = a.post("/v1/auth/admin/users/" + b.userId + "/relationships", map("role", "USER", "deny", true));
        assertThat(deny.status()).as(deny.body()).isEqualTo(403);
        assertThat(Client.gateway().login(b.email, Client.PASSWORD).status()).as("b was left alone").isEqualTo(201);

        assertThat(awaitAudit(owner, "type=ADMIN_ACTION_DENIED&userId=" + b.userId)).isNotEmpty();
        assertThat(owner.call("PUT", "/v1/auth/admin/users/" + b.userId + "/status", map("status", "SUSPENDED")).status()).isEqualTo(200);
    }
}
