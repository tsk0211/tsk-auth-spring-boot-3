package dev.tsk.genericauth.gateway.crosssite;

import java.util.ArrayList;
import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code generic-auth.cross-site.*}: what the gateway needs when the UI is served from another host than the gateway
 * (static mode, see DEPLOY.md). Everything is off by default: in the default set-up the UI's nginx forwards the API
 * paths, so the browser sees one origin and needs neither CORS nor shared cookies.
 */
@ConfigurationProperties(prefix = "generic-auth.cross-site")
public class CrossSiteProperties {

    /** Exact origins allowed to call the gateway from a browser, for example https://app.example.com. Empty = CORS off. */
    private List<String> allowedOrigins = new ArrayList<>();

    /** Whether those origins may send cookies; the refresh call needs them. */
    private boolean allowCredentials = true;

    /** How long a browser may cache a preflight answer, in seconds. */
    private long maxAgeSeconds = 3600;

    /**
     * The parent domain the UI and the gateway share, for example example.com for app.example.com and
     * api.example.com. When set, the CSRF cookie gets this Domain so the UI's script can read it. Empty = unchanged.
     */
    private String csrfCookieDomain = "";

    public List<String> getAllowedOrigins() { return allowedOrigins; }
    public void setAllowedOrigins(List<String> allowedOrigins) {
        this.allowedOrigins = allowedOrigins == null ? new ArrayList<>() : allowedOrigins;
    }

    public boolean isAllowCredentials() { return allowCredentials; }
    public void setAllowCredentials(boolean allowCredentials) { this.allowCredentials = allowCredentials; }

    public long getMaxAgeSeconds() { return maxAgeSeconds; }
    public void setMaxAgeSeconds(long maxAgeSeconds) { this.maxAgeSeconds = maxAgeSeconds; }

    public String getCsrfCookieDomain() { return csrfCookieDomain; }
    public void setCsrfCookieDomain(String csrfCookieDomain) {
        this.csrfCookieDomain = csrfCookieDomain == null ? "" : csrfCookieDomain;
    }
}
