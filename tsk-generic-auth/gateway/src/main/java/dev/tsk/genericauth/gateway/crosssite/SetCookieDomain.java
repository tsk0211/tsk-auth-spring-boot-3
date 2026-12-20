package dev.tsk.genericauth.gateway.crosssite;

import java.util.Locale;
import java.util.regex.Pattern;

/** Adds a Domain attribute to one named cookie in a {@code Set-Cookie} header value. No state, no I/O. */
final class SetCookieDomain {

    private static final Pattern HOST = Pattern.compile("^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$");

    private SetCookieDomain() {}

    /**
     * Checks a configured domain: a host name with at least one dot, such as example.com. A leading dot is dropped
     * (browsers ignore it anyway).
     *
     * @throws IllegalStateException for anything else, so a typo stops start-up instead of breaking every login
     */
    static String validDomain(String raw) {
        String value = raw == null ? "" : raw.trim();
        if (value.startsWith(".")) value = value.substring(1);
        if (!HOST.matcher(value).matches()) {
            throw new IllegalStateException("generic-auth.cross-site.csrf-cookie-domain (COOKIE_DOMAIN) must be a host "
                    + "name such as example.com, but was: " + raw);
        }
        return value;
    }

    /**
     * @return {@code header} with {@code ; Domain=<domain>} added when it sets the cookie {@code name} and has no
     *         Domain yet; any other header unchanged
     */
    static String apply(String header, String name, String domain) {
        if (header == null || !header.startsWith(name + "=")) return header;
        if (header.toLowerCase(Locale.ROOT).contains("; domain=")) return header;
        return header + "; Domain=" + domain;
    }
}
