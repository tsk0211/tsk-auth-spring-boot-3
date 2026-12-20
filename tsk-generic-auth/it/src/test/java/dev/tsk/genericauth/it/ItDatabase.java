package dev.tsk.genericauth.it;

/**
 * The PostgreSQL database the stack runs on. By default a throw-away Docker container ({@link DockerPostgres}); with
 * {@code TSK_GA_IT_JDBC_URL} set, an existing empty database ({@link ExternalPostgres}), for machines without Docker.
 */
interface ItDatabase {

    /** JDBC URL the services connect to (user and password: generic / generic). */
    String jdbcUrl();

    /** Releases the database (stops the container); nothing for an external one. */
    void stop();

    static ItDatabase start() throws Exception {
        String external = System.getenv("TSK_GA_IT_JDBC_URL");
        return external == null || external.isBlank() ? DockerPostgres.start() : new ExternalPostgres(external);
    }
}
