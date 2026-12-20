package dev.tsk.genericauth.adaptmongo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * The library with its whole storage on MongoDB. Nothing here replaces a bean by hand: putting auth-adapter-mongo on
 * the classpath in place of auth-adapter-jpa is the whole swap. Users, credentials, sessions, login state, keys,
 * roles and the rest live in MongoDB, and there is no JPA, JDBC or Flyway on the classpath.
 */
@SpringBootApplication
public class AdaptMongoApplication {

    public static void main(String[] args) {
        SpringApplication.run(AdaptMongoApplication.class, args);
    }
}
