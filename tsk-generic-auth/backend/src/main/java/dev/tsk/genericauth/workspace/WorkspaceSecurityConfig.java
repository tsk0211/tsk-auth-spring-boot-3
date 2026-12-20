package dev.tsk.genericauth.workspace;

import dev.tsk.auth.autoconfigure.security.JwtAuthFilter;
import dev.tsk.auth.provider.m2m.ApiKeyAuthFilter;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * DEMO ONLY. The library's own security chain covers only the library's own paths; an application's endpoints need a chain
 * of their own. This one asks for a signed-in caller on {@code /app/**} by reading the access token with the library's
 * {@link JwtAuthFilter}, which is all {@code @Authorize} and the audit trail need to know who is calling, or a
 * person's API key with the m2m module's {@link ApiKeyAuthFilter}.
 */
@Configuration
public class WorkspaceSecurityConfig {

    @Bean
    @Order(1)
    public SecurityFilterChain workspaceChain(HttpSecurity http, ObjectProvider<JwtAuthFilter> jwt,
                                              ObjectProvider<ApiKeyAuthFilter> apiKeys) throws Exception {
        http.securityMatcher("/app/**")
                .csrf(AbstractHttpConfigurer::disable)   // bearer tokens only, no cookie authenticates these routes
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                // No valid token or key: 401, as everywhere else in the API (Spring's default here would be 403).
                .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)));
        JwtAuthFilter filter = jwt.getIfAvailable();
        if (filter != null) http.addFilterBefore(filter, UsernamePasswordAuthenticationFilter.class);
        // A person's API key (X-API-Key or "Bearer tsk_ak_..."), when machine logins are on. The key acts as its owner,
        // narrowed to its scopes: @Authorize("data:write") needs a key with data:write (or data:*, or *).
        ApiKeyAuthFilter keys = apiKeys.getIfAvailable();
        if (keys != null) http.addFilterBefore(keys, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }
}
