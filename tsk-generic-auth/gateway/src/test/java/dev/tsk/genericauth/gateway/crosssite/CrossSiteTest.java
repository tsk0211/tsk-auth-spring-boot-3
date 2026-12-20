package dev.tsk.genericauth.gateway.crosssite;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.web.cors.CorsConfiguration;

class CrossSiteTest {

    @Test
    void addsTheSharedDomainToTheCsrfCookieOnly() {
        String csrf = SetCookieDomain.apply("XSRF-TOKEN=abc; Path=/", "XSRF-TOKEN", "example.com");
        String refresh = SetCookieDomain.apply("_rf=x; Path=/v1/auth; HttpOnly", "XSRF-TOKEN", "example.com");

        assertThat(csrf).isEqualTo("XSRF-TOKEN=abc; Path=/; Domain=example.com");
        assertThat(refresh).isEqualTo("_rf=x; Path=/v1/auth; HttpOnly");
    }

    @Test
    void keepsADomainThatIsAlreadySet() {
        String header = "XSRF-TOKEN=abc; Domain=other.com; Path=/";
        assertThat(SetCookieDomain.apply(header, "XSRF-TOKEN", "example.com")).isEqualTo(header);
    }

    @Test
    void rewritesEverySetCookieHeader() {
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.SET_COOKIE, "_sid=SE1; Path=/");
        headers.add(HttpHeaders.SET_COOKIE, "XSRF-TOKEN=t; Path=/");

        new CsrfCookieDomainFilter(".example.com").rewrite(headers);

        assertThat(headers.get(HttpHeaders.SET_COOKIE))
                .containsExactly("_sid=SE1; Path=/", "XSRF-TOKEN=t; Path=/; Domain=example.com");
    }

    @Test
    void refusesADomainThatIsNotAHostName() {
        assertThatThrownBy(() -> SetCookieDomain.validDomain("https://example.com")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> SetCookieDomain.validDomain("localhost")).isInstanceOf(IllegalStateException.class);
        assertThat(SetCookieDomain.validDomain(" example.com ")).isEqualTo("example.com");
    }

    @Test
    void corsAllowsTheListedOriginsWithCredentials() {
        CrossSiteProperties props = new CrossSiteProperties();
        props.setAllowedOrigins(List.of(" https://app.example.com/ ", ""));

        CorsConfiguration cors = CrossSiteConfig.corsConfiguration(props);

        assertThat(cors.getAllowedOrigins()).containsExactly("https://app.example.com");
        assertThat(cors.getAllowCredentials()).isTrue();
        assertThat(cors.checkOrigin("https://app.example.com")).isEqualTo("https://app.example.com");
        assertThat(cors.checkOrigin("https://evil.example.net")).isNull();
    }

    @Test
    void refusesAWildcardOrigin() {
        CrossSiteProperties props = new CrossSiteProperties();
        props.setAllowedOrigins(List.of("*"));
        assertThatThrownBy(() -> CrossSiteConfig.corsConfiguration(props)).isInstanceOf(IllegalStateException.class);
    }
}
