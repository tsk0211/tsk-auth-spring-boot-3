package dev.tsk.genericauth.gateway.crosssite;

import java.util.List;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.reactive.CorsWebFilter;
import org.springframework.web.cors.reactive.UrlBasedCorsConfigurationSource;

/**
 * The two things a UI on another host needs from the gateway, each switched on by its own setting and off by default:
 * CORS for the listed origins ({@code CORS_ALLOWED_ORIGINS}) and a readable CSRF cookie ({@code COOKIE_DOMAIN}).
 * The services behind the gateway keep CORS off ({@code tsk.auth.cors.enabled=false}), so headers are never doubled.
 */
@Configuration
@EnableConfigurationProperties(CrossSiteProperties.class)
public class CrossSiteConfig {

    static final List<String> METHODS = List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS");

    @Bean
    @Conditional(PropertySetCondition.CorsOrigins.class)
    public CorsWebFilter crossSiteCorsFilter(CrossSiteProperties props) {
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", corsConfiguration(props));
        return new CorsWebFilter(source);
    }

    @Bean
    @Conditional(PropertySetCondition.CsrfCookieDomain.class)
    public CsrfCookieDomainFilter csrfCookieDomainFilter(CrossSiteProperties props) {
        return new CsrfCookieDomainFilter(props.getCsrfCookieDomain());
    }

    /**
     * Exact origins only: a wildcard together with credentials would let any site act with the user's cookies, so it
     * stops start-up instead.
     */
    static CorsConfiguration corsConfiguration(CrossSiteProperties props) {
        List<String> origins = props.getAllowedOrigins().stream()
                .map(String::trim)
                .filter(o -> !o.isEmpty())
                .map(o -> o.replaceAll("/+$", ""))
                .toList();
        if (origins.stream().anyMatch(o -> o.contains("*"))) {
            throw new IllegalStateException("generic-auth.cross-site.allowed-origins (CORS_ALLOWED_ORIGINS) must list exact "
                    + "origins such as https://app.example.com; wildcards are not accepted");
        }
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(origins);
        cors.setAllowedMethods(METHODS);
        cors.setAllowedHeaders(List.of("*"));
        cors.setExposedHeaders(List.of("Retry-After", "WWW-Authenticate"));
        cors.setAllowCredentials(props.isAllowCredentials());
        cors.setMaxAge(props.getMaxAgeSeconds());
        return cors;
    }
}
