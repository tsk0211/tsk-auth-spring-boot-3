package dev.tsk.genericauth.adapt.authz;

import dev.tsk.auth.autoconfigure.security.JwtAuthFilter;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * The library's security chain covers only its own paths, so the application's {@code /adapt/**} endpoints get a
 * chain of their own that reads the access token with the library's filter.
 */
@Configuration(proxyBeanMethods = false)
public class AdaptSecurityConfiguration {

    @Bean
    @Order(1)
    public SecurityFilterChain adaptChain(HttpSecurity http, ObjectProvider<JwtAuthFilter> jwt) throws Exception {
        http.securityMatcher("/adapt/**")
                .csrf(AbstractHttpConfigurer::disable)   // bearer tokens only; no cookie authenticates these routes
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated());
        JwtAuthFilter filter = jwt.getIfAvailable();
        if (filter != null) http.addFilterBefore(filter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }
}
