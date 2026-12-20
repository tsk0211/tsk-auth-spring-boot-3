package dev.tsk.genericauth.adapt;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * A child application of tsk-auth that brings its own implementation of the library's parts. Every class in this
 * module is an ordinary Spring bean; the library steps aside for each one (it registers its own only when the
 * application has none). See README.md for the list of swaps and the test that proves each.
 */
@SpringBootApplication
public class AdaptApplication {

    public static void main(String[] args) {
        SpringApplication.run(AdaptApplication.class, args);
    }
}
