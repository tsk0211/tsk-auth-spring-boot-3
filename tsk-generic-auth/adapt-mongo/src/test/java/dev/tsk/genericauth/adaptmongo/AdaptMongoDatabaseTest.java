package dev.tsk.genericauth.adaptmongo;

import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * A test that starts the whole application on a random port against MongoDB. It is skipped when
 * {@code TSK_GA_MONGO_URI} is not set; when it is set and MongoDB cannot be reached, start-up (which creates the
 * library's indexes) fails and so does the test.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@EnabledIfEnvironmentVariable(named = "TSK_GA_MONGO_URI", matches = ".+",
        disabledReason = "TSK_GA_MONGO_URI is not set: no MongoDB to run against")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
public @interface AdaptMongoDatabaseTest {
}
