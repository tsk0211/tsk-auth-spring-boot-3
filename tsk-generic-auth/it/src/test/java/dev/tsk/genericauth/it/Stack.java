package dev.tsk.genericauth.it;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The whole TSK Generic Auth stack, started once per test JVM:
 * PostgreSQL ({@link ItDatabase}) -> auth service -> agent service -> gateway.
 *
 * <p>The three services are the real, built jars, started as separate processes, exactly as they run in Docker
 * Compose. Build them first (see tsk-generic-auth/README.md). Their logs go to {@code target/it-logs}.
 */
final class Stack {

    static final String OWNER_EMAIL = "owner@generic.test";
    static final String OWNER_PASSWORD = "Owner-pass-12345";

    static final int AUTH_PORT = 18080;
    static final int AGENT_PORT = 18081;
    static final int GATEWAY_PORT = 18090;

    private static Stack instance;

    private final ItDatabase database;
    private final List<Process> processes = new ArrayList<>();
    private final String masterSecret;

    static synchronized Stack get() {
        if (instance == null) {
            try {
                instance = new Stack();
            } catch (Exception e) {
                throw new IllegalStateException("The stack could not be started: " + e.getMessage(), e);
            }
        }
        return instance;
    }

    static String gateway() {
        return "http://localhost:" + GATEWAY_PORT;
    }

    static String auth() {
        return "http://localhost:" + AUTH_PORT;
    }

    static String agent() {
        return "http://localhost:" + AGENT_PORT;
    }

    private Stack() throws Exception {
        byte[] secret = new byte[32];
        new SecureRandom().nextBytes(secret);
        masterSecret = Base64.getEncoder().encodeToString(secret);

        database = ItDatabase.start();
        String jdbc = database.jdbcUrl();

        Path logs = Path.of("target", "it-logs");
        Files.createDirectories(logs);

        // The auth service goes first: it creates the auth tables that the other service uses too.
        Map<String, String> authEnv = new HashMap<>(Map.of(
                "SERVER_PORT", String.valueOf(AUTH_PORT),
                "SPRING_DATASOURCE_URL", jdbc,
                "TSK_MASTER_SECRET", masterSecret,
                "OWNER_EMAIL", OWNER_EMAIL,
                "OWNER_PASSWORD", OWNER_PASSWORD,
                "DEV_OUTBOX_ENABLED", "true",
                "ALLOW_RESERVED_EMAIL_DOMAINS", "true"));
        // Optional: run the same tests against the backend's Spring profiles, e.g. TSK_GA_IT_PROFILES=redis
        // (with REDIS_HOST). Unset: the default, PostgreSQL-only set-up.
        passThrough(authEnv, "TSK_GA_IT_PROFILES", "SPRING_PROFILES_ACTIVE");
        passThrough(authEnv, "REDIS_HOST", "REDIS_HOST");
        passThrough(authEnv, "KAFKA_BOOTSTRAP_SERVERS", "KAFKA_BOOTSTRAP_SERVERS");
        start("auth", jar("backend"), logs, authEnv);
        waitUp("auth", auth() + "/actuator/health");

        start("agent", jar("agent-service"), logs, Map.of(
                "SERVER_PORT", String.valueOf(AGENT_PORT),
                "SPRING_DATASOURCE_URL", jdbc));
        waitUp("agent", agent() + "/actuator/health");

        start("gateway", jar("gateway"), logs, Map.of(
                "SERVER_PORT", String.valueOf(GATEWAY_PORT),
                "BACKEND_URL", auth(),
                "AGENT_SERVICE_URL", agent(),
                "TSK_AUTH_GATEWAY_JWKS_URL", auth() + "/.well-known/jwks.json"));
        waitUp("gateway", gateway() + "/api/public/ping");

        Runtime.getRuntime().addShutdownHook(new Thread(this::stop));
    }

    private static void passThrough(Map<String, String> env, String from, String to) {
        String value = System.getenv(from);
        if (value != null && !value.isBlank()) {
            env.put(to, value);
        }
    }

    private static Path jar(String module) throws IOException {
        Path target = Path.of("..", module, "target");
        if (!Files.isDirectory(target)) {
            throw new IllegalStateException("Build " + module + " first: mvn -f ../" + module + "/pom.xml package -DskipTests");
        }
        try (DirectoryStream<Path> jars = Files.newDirectoryStream(target, "*.jar")) {
            for (Path jar : jars) {
                if (!jar.getFileName().toString().endsWith(".jar.original")) {
                    return jar.toAbsolutePath();
                }
            }
        }
        throw new IllegalStateException("No jar in " + target + ". Build it first: mvn -f ../" + module + "/pom.xml package -DskipTests");
    }

    private void start(String name, Path jar, Path logs, Map<String, String> env) throws IOException {
        String java = Path.of(System.getProperty("java.home"), "bin", "java").toString();
        ProcessBuilder pb = new ProcessBuilder(java, "-jar", jar.toString());
        pb.environment().putAll(env);
        // Run from the logs folder so no application.properties in the working directory can leak in.
        pb.directory(logs.toFile());
        pb.redirectErrorStream(true);
        pb.redirectOutput(logs.resolve(name + ".log").toFile());
        processes.add(pb.start());
    }

    private static void waitUp(String name, String url) throws Exception {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
        long deadline = System.currentTimeMillis() + Duration.ofMinutes(3).toMillis();
        while (System.currentTimeMillis() < deadline) {
            try {
                HttpResponse<String> r = client.send(
                        HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(3)).build(),
                        HttpResponse.BodyHandlers.ofString());
                if (r.statusCode() == 200) {
                    return;
                }
            } catch (IOException ignored) {
                // not up yet
            }
            Thread.sleep(1000);
        }
        throw new IllegalStateException(name + " did not become healthy at " + url + " (see target/it-logs/" + name + ".log)");
    }

    private void stop() {
        for (int i = processes.size() - 1; i >= 0; i--) {
            processes.get(i).destroy();
        }
        database.stop();
    }

    /** Runs a command, returns its output, and fails loudly if it exits with an error. */
    static String run(String... command) throws Exception {
        Process p = new ProcessBuilder(command).redirectErrorStream(true).start();
        String out = new String(p.getInputStream().readAllBytes());
        if (p.waitFor() != 0) {
            throw new IllegalStateException(String.join(" ", command) + " failed: " + out);
        }
        return out;
    }
}
