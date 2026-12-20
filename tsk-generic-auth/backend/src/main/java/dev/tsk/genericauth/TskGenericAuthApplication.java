package dev.tsk.genericauth;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * The auth service of the app.
 *
 * <p>Nothing special is needed to make the library find {@code TskGenericUser}: the JPA adapter scans the application's own
 * packages as well as its own. (Older versions replaced Spring Boot's default scan and needed an explicit
 * {@code @EntityScan} listing both.)
 */
@SpringBootApplication
public class TskGenericAuthApplication {
    public static void main(String[] args) {
        SpringApplication.run(TskGenericAuthApplication.class, args);
    }
}
