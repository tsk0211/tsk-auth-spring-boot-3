package dev.tsk.genericauth.it;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Machine logins (auth-provider-m2m, on by default): a person's API keys, and OAuth clients that get a token with the
 * client-credentials grant. Both are logins without a person at a keyboard, so both are narrower than the person.
 */
class MachineLoginIT extends StackTest {

    private static String keysOf(Client c) {
        return "/v1/auth/accounts/" + c.userId + "/apikeys";
    }

    private static Client.Resp withKey(String key, String method, String path, Object body) {
        return Client.gateway().send(method, path, body, Map.of("X-API-Key", key));
    }

    @Test
    void K1_an_api_key_is_shown_once_listed_without_its_secret_and_works_until_revoked() {
        Client ana = Client.newUser("k1");
        Client.Resp created = ana.post(keysOf(ana), map("name", "reporting", "scopes", List.of("data:read", "data:write"),
                "validityDays", 30));
        assertThat(created.status()).isEqualTo(201);
        String key = created.text("key");
        String keyId = created.text("id");
        assertThat(key).startsWith("tsk_ak_");
        assertThat(created.text("expiresAt")).isNotNull();

        JsonNode mine = null;
        for (JsonNode k : ana.get(keysOf(ana)).json().get("keys")) {
            if (keyId.equals(k.get("id").asText())) mine = k;
        }
        assertThat(mine).as("the new key is listed").isNotNull();
        assertThat(mine.has("key")).as("the secret is never listed").isFalse();
        assertThat(key).startsWith(mine.get("displayPrefix").asText());

        // The key acts as Ana on the application's endpoints, sent either way the library accepts.
        Client.Resp ws = withKey(key, "POST", "/app/workspaces", map("name", "Made by a script"));
        assertThat(ws.status()).isEqualTo(201);
        assertThat(ana.as(key, "GET", "/app/workspaces/" + ws.text("id"), null).status()).isEqualTo(200);

        assertThat(ana.call("DELETE", keysOf(ana) + "/" + keyId, null).status()).isEqualTo(200);
        assertThat(withKey(key, "GET", "/app/workspaces/" + ws.text("id"), null).status()).isEqualTo(401);
        assertThat(ana.call("DELETE", keysOf(ana) + "/nope", null).text("code")).isEqualTo("API_KEY_NOT_FOUND");
    }

    @Test
    void K2_a_key_is_limited_to_its_scopes_and_cannot_manage_keys_or_reach_the_admin_api() {
        Client ana = Client.newUser("k2");
        String key = ana.post(keysOf(ana), map("name", "read-only", "scopes", List.of("data:read"))).text("key");
        String ws = ana.post("/app/workspaces", map("name", "Ana's")).text("id");

        assertThat(withKey(key, "GET", "/app/workspaces/" + ws, null).status()).isEqualTo(200);
        assertThat(withKey(key, "POST", "/app/workspaces", map("name", "no")).status())
                .as("Ana may write, this key may only read").isEqualTo(403);

        Client.Resp manage = withKey(key, "GET", keysOf(ana), null);
        assertThat(manage.status()).isEqualTo(403);
        assertThat(manage.text("code")).isEqualTo("API_KEY_NOT_ALLOWED");

        Client owner = Client.owner();
        String ownerKey = owner.post(keysOf(owner), map("name", "all", "scopes", List.of("*"))).text("key");
        assertThat(withKey(ownerKey, "GET", "/v1/auth/admin/users", null).status())
                .as("the admin API wants a signed-in person, whatever the key's scopes").isEqualTo(403);
    }

    @Test
    void K3_keys_belong_to_their_account_only() {
        Client ana = Client.newUser("k3a");
        Client ben = Client.newUser("k3b");
        Client.Resp other = ana.post(keysOf(ben), map("name", "x", "scopes", List.of("*")));
        assertThat(other.status()).isEqualTo(403);
        assertThat(other.text("code")).isEqualTo("NOT_YOUR_ACCOUNT");
        assertThat(Client.gateway().anonymous("GET", keysOf(ana), null).status()).isEqualTo(401);
    }

    @Test
    void C1_an_oauth_client_gets_a_token_that_works_at_the_gateway_with_the_client_role() {
        Client owner = Client.owner();
        Client.Resp created = owner.post("/v1/auth/admin/clients", map("name", "billing-sync", "scopes", List.of("data:read")));
        assertThat(created.status()).isEqualTo(201);
        String clientId = created.text("clientId");
        String secret = created.text("clientSecret");
        assertThat(secret).isNotBlank();

        Client machine = Client.gateway();
        Client.Resp token = machine.form("/oauth/token", Map.of("grant_type", "client_credentials",
                "client_id", clientId, "client_secret", secret, "scope", "data:read"));
        assertThat(token.status()).isEqualTo(200);
        assertThat(token.text("token_type")).isEqualTo("Bearer");
        assertThat(token.json().get("expires_in").asInt()).isEqualTo(300);
        String access = token.text("access_token");

        JsonNode who = machine.as(access, "GET", "/api/whoami", null).json();
        assertThat(who.get("userId").asText()).isEqualTo("client:" + clientId);
        assertThat(who.get("roles").toString()).contains("CLIENT");
        assertThat(machine.as(access, "GET", "/api/admin/summary", null).status())
                .as("a client is not an administrator").isEqualTo(403);
    }

    @Test
    void C2_wrong_secrets_and_unregistered_scopes_are_refused_and_a_deleted_client_gets_nothing() {
        Client owner = Client.owner();
        Client.Resp created = owner.post("/v1/auth/admin/clients", map("name", "c2", "scopes", List.of("data:read")));
        String clientId = created.text("clientId");
        String secret = created.text("clientSecret");
        Client machine = Client.gateway();

        Client.Resp wrong = machine.form("/oauth/token", Map.of("grant_type", "client_credentials",
                "client_id", clientId, "client_secret", secret + "x"));
        assertThat(wrong.status()).isEqualTo(401);
        assertThat(wrong.text("error")).isEqualTo("invalid_client");

        Client.Resp scope = machine.form("/oauth/token", Map.of("grant_type", "client_credentials",
                "client_id", clientId, "client_secret", secret, "scope", "system:config"));
        assertThat(scope.status()).isEqualTo(400);
        assertThat(scope.text("error")).isEqualTo("invalid_scope");

        assertThat(owner.call("DELETE", "/v1/auth/admin/clients/" + clientId, null).status()).isEqualTo(200);
        assertThat(machine.form("/oauth/token", Map.of("grant_type", "client_credentials",
                "client_id", clientId, "client_secret", secret)).status()).isEqualTo(401);
        assertThat(owner.call("DELETE", "/v1/auth/admin/clients/" + clientId + "-nope", null).status()).isEqualTo(404);
    }

    @Test
    void C3_only_an_administrator_registers_clients() {
        Client user = Client.newUser("c3");
        assertThat(user.post("/v1/auth/admin/clients", map("name", "mine", "scopes", List.of("data:read"))).status())
                .isEqualTo(403);
    }
}
