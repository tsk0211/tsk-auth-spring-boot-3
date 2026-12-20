package dev.tsk.genericauth.adapt.rules;

import dev.tsk.auth.autoconfigure.security.ClientIpExtractor;
import dev.tsk.auth.core.port.ClientIpResolver;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Set;
import java.util.function.Function;

/**
 * The application's {@link ClientIpResolver}: behind its own edge proxy the client address arrives in
 * {@value #HEADER}. The header is believed only when the direct peer is this machine (the proxy), never from
 * anyone else.
 *
 * <p>It extends the library's {@code ClientIpExtractor} rather than implementing the port alone because the
 * library's controllers ask for that class, not for the port (finding A3 in README.md); the library registers its
 * own only when no bean of that class exists.
 */
@Component
public class AdaptClientIpResolver extends ClientIpExtractor implements AdaptCounted {

    public static final String HEADER = "X-Adapt-Client-Ip";
    private static final Set<String> LOCAL_PROXY = Set.of("127.0.0.1", "0:0:0:0:0:0:0:1", "::1");

    private final AdaptCalls calls = new AdaptCalls();

    public AdaptClientIpResolver() {
        super(false, null, List.of());
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public String resolve(String directIp, Function<String, List<String>> headerValues) {
        calls.hit("resolve");
        if (directIp != null && LOCAL_PROXY.contains(directIp)) {
            List<String> values = headerValues.apply(HEADER);
            if (values != null && !values.isEmpty() && looksLikeIpv4(values.get(0).trim())) {
                return values.get(0).trim();
            }
        }
        return super.resolve(directIp, headerValues);
    }

    private static boolean looksLikeIpv4(String value) {
        String[] parts = value.split("\\.");
        if (parts.length != 4) return false;
        for (String part : parts) {
            if (part.isEmpty() || part.length() > 3 || !part.chars().allMatch(Character::isDigit)) return false;
            if (Integer.parseInt(part) > 255) return false;
        }
        return true;
    }
}
