package dev.tsk.genericauth.gateway.crosssite;

import java.util.List;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

/**
 * Gives the auth service's {@code XSRF-TOKEN} cookie the shared parent domain, just before the response leaves.
 *
 * Why: the token call ({@code POST /v1/auth/sessions/{id}/tokens}) needs the double-submit header, which the UI's script
 * copies from that cookie. The auth service sets it host-only, on the gateway's host, where a UI on app.example.com
 * cannot read it. With {@code Domain=example.com} it can, and the browser still sends it only to example.com hosts.
 * The cookie's value, HttpOnly flag and the server-side check are untouched.
 */
public class CsrfCookieDomainFilter implements GlobalFilter, Ordered {

    static final String CSRF_COOKIE = "XSRF-TOKEN";

    private final String domain;

    public CsrfCookieDomainFilter(String domain) {
        this.domain = SetCookieDomain.validDomain(domain);
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpResponse response = exchange.getResponse();
        response.beforeCommit(() -> {
            rewrite(response.getHeaders());
            return Mono.empty();
        });
        return chain.filter(exchange);
    }

    void rewrite(HttpHeaders headers) {
        List<String> cookies = headers.get(HttpHeaders.SET_COOKIE);
        if (cookies == null || cookies.isEmpty()) return;
        headers.put(HttpHeaders.SET_COOKIE,
                cookies.stream().map(c -> SetCookieDomain.apply(c, CSRF_COOKIE, domain)).toList());
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE;
    }
}
