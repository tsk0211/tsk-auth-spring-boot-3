package dev.tsk.genericauth.it;

/**
 * A database someone else runs, given as {@code TSK_GA_IT_JDBC_URL}. It must be empty, and its user
 * {@code generic} (password {@code generic}) must own it: the services create every table themselves.
 */
record ExternalPostgres(String jdbcUrl) implements ItDatabase {

    @Override
    public void stop() {
        // not ours to stop
    }
}
