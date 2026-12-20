package dev.tsk.genericauth.it;

import java.time.Duration;
import java.util.UUID;

/**
 * PostgreSQL in a throw-away container, through the docker CLI (not Testcontainers: the version bundled with Spring
 * Boot 3.5 talks an API version that current Docker engines reject). A random free host port is published on
 * localhost only, and the container is removed when it stops.
 */
final class DockerPostgres implements ItDatabase {

    private static final String IMAGE = "postgres:17";

    private final String containerName;
    private final String jdbcUrl;

    private DockerPostgres(String containerName, String jdbcUrl) {
        this.containerName = containerName;
        this.jdbcUrl = jdbcUrl;
    }

    static DockerPostgres start() throws Exception {
        String name = "generic-auth-it-" + UUID.randomUUID().toString().substring(0, 8);
        Stack.run("docker", "run", "-d", "--rm", "--name", name,
                "-e", "POSTGRES_DB=genericauthdb", "-e", "POSTGRES_USER=generic", "-e", "POSTGRES_PASSWORD=generic",
                "-p", "127.0.0.1::5432", IMAGE);
        String hostPort = Stack.run("docker", "port", name, "5432/tcp").trim().split("\\R")[0];
        String jdbc = "jdbc:postgresql://127.0.0.1:" + hostPort.substring(hostPort.lastIndexOf(':') + 1) + "/genericauthdb";
        DockerPostgres db = new DockerPostgres(name, jdbc);
        db.waitUntilReady();
        return db;
    }

    @Override
    public String jdbcUrl() {
        return jdbcUrl;
    }

    @Override
    public void stop() {
        try {
            Stack.run("docker", "stop", containerName);   // started with --rm, so stopping also removes it
        } catch (Exception ignored) {
            // best effort
        }
    }

    private void waitUntilReady() throws Exception {
        long deadline = System.currentTimeMillis() + Duration.ofMinutes(2).toMillis();
        while (System.currentTimeMillis() < deadline) {
            Process p = new ProcessBuilder("docker", "exec", containerName, "pg_isready", "-U", "generic", "-d", "genericauthdb")
                    .redirectErrorStream(true).start();
            p.getInputStream().readAllBytes();
            if (p.waitFor() == 0) {
                return;
            }
            Thread.sleep(500);
        }
        throw new IllegalStateException("PostgreSQL did not become ready in container " + containerName);
    }
}
