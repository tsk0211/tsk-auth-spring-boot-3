package dev.tsk.genericauth.adapt;

import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * A test that starts the whole application on a random port against PostgreSQL. It is skipped when
 * {@code TSK_GA_PG_URL} is not set; when it is set and the database cannot be reached, the context fails to start
 * and the test fails.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@EnabledIfEnvironmentVariable(named = "TSK_GA_PG_URL", matches = ".+",
        disabledReason = "TSK_GA_PG_URL is not set: no PostgreSQL to run against")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
public @interface AdaptDatabaseTest {
}
