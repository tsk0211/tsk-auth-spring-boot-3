package dev.tsk.genericauth.adapt;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/** One browser against the running test server: a cookie jar that honours cookie paths, and JSON in and out. */
final class AdaptHttp {

    static final String PASSWORD = "adapt-password-1";
    private static final ObjectMapper JSON = new ObjectMapper();

    private final String base;
    private final HttpClient http = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NEVER).connectTimeout(Duration.ofSeconds(5)).build();
    private final Map<String, String[]> jar = new LinkedHashMap<>();   // name -> {value, path}

    String accessToken;
    String sessionId;
    String userId;

    AdaptHttp(int port) {
        this.base = "http://localhost:" + port;
    }

    record Resp(int status, String body, HttpHeaders headers) {
        JsonNode json() {
            try {
                return body == null || body.isBlank() ? JSON.nullNode() : JSON.readTree(body);
            } catch (IOException e) {
                throw new IllegalStateException("Not JSON: " + body, e);
            }
        }

        String text(String field) {
            JsonNode n = json().get(field);
            return n == null || n.isNull() ? null : n.asText();
        }
    }

    static String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@adapt.test";
    }

    Resp send(String method, String path, Object body, Map<String, String> headers) {
        try {
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(base + path)).timeout(Duration.ofSeconds(20));
            if (body != null) b.header("Content-Type", "application/json");
            headers.forEach(b::header);
            String cookies = cookieHeader(path);
            if (!cookies.isEmpty()) b.header("Cookie", cookies);
            String payload = body == null ? null : JSON.writeValueAsString(body);
            b.method(method, payload == null ? HttpRequest.BodyPublishers.noBody()
                    : HttpRequest.BodyPublishers.ofString(payload));
            HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
            store(r.headers());
            return new Resp(r.statusCode(), r.body(), r.headers());
        } catch (IOException e) {
            throw new IllegalStateException(method + " " + path + " failed: " + e, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(method + " " + path + " interrupted", e);
        }
    }

    Resp anonymous(String method, String path, Object body) {
        return send(method, path, body, Map.of());
    }

    /** A call as the signed-in user. */
    Resp call(String method, String path, Object body) {
        return send(method, path, body, accessToken == null ? Map.of() : Map.of("Authorization", "Bearer " + accessToken));
    }

    Resp signUp(String email, String password) {
        return anonymous("POST", "/v1/auth/accounts", Map.of("email", email, "password", password));
    }

    String startLogin(String identifier, String method) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("identifier", identifier);
        if (method != null) body.put("method", method);
        Resp r = anonymous("POST", "/v1/auth/sessions", body);
        if (r.status() != 201) throw new IllegalStateException("start login: " + r.status() + " " + r.body());
        return r.text("id");
    }

    Resp submit(String loginId, Map<String, Object> body) {
        Resp r = anonymous("POST", "/v1/auth/sessions/" + loginId + "/factors", body);
        if (r.status() == 201) remember(r);
        return r;
    }

    Resp login(String identifier, String password) {
        return submit(startLogin(identifier, null), Map.of("value", password));
    }

    void remember(Resp r) {
        accessToken = r.text("accessToken");
        sessionId = r.text("sessionId");
        userId = r.text("userId");
    }

    Resp refresh() {
        String xsrf = cookie("XSRF-TOKEN");
        return send("POST", "/v1/auth/sessions/" + sessionId + "/tokens", null,
                xsrf == null ? Map.of() : Map.of("X-XSRF-TOKEN", xsrf));
    }

    /** A new account, signed in, with no second factor. */
    static AdaptHttp newUser(int port, String prefix) {
        AdaptHttp c = new AdaptHttp(port);
        String email = uniqueEmail(prefix);
        Resp up = c.signUp(email, PASSWORD);
        if (up.status() != 201) throw new IllegalStateException("sign-up: " + up.status() + " " + up.body());
        Resp in = c.login(email, PASSWORD);
        if (in.status() != 201) throw new IllegalStateException("login: " + in.status() + " " + in.body());
        return c;
    }

    String cookie(String name) {
        String[] c = jar.get(name);
        return c == null ? null : c[0];
    }

    private String cookieHeader(String path) {
        StringBuilder sb = new StringBuilder();
        jar.forEach((name, c) -> {
            if (path.startsWith(c[1]) || "/".equals(c[1])) sb.append(sb.isEmpty() ? "" : "; ").append(name).append('=').append(c[0]);
        });
        return sb.toString();
    }

    private void store(HttpHeaders headers) {
        for (String line : headers.allValues("set-cookie")) {
            String[] parts = line.split(";");
            int eq = parts[0].indexOf('=');
            if (eq < 0) continue;
            String name = parts[0].substring(0, eq).trim();
            String value = parts[0].substring(eq + 1).trim();
            String path = "/";
            boolean expired = value.isEmpty();
            for (int i = 1; i < parts.length; i++) {
                String attr = parts[i].trim();
                if (attr.regionMatches(true, 0, "Path=", 0, 5)) path = attr.substring(5);
                if (attr.equalsIgnoreCase("Max-Age=0")) expired = true;
            }
            if (expired) jar.remove(name);
            else jar.put(name, new String[]{value, path});
        }
    }
}
