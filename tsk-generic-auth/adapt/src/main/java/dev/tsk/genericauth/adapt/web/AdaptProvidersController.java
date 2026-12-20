package dev.tsk.genericauth.adapt.web;

import dev.tsk.auth.autoconfigure.controller.ProvidersApi;
import dev.tsk.auth.core.mfa.FactorService;
import dev.tsk.genericauth.adapt.login.AdaptLoginCodeAuthProvider;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The application's answer to {@code GET /v1/auth/providers}. It implements the library's {@link ProvidersApi}, so
 * the library mounts it at the same path and its own controller backs off. Besides password sign-in it lists the
 * application's one-time login code method, which the library's controller knows nothing about.
 */
@RestController
public class AdaptProvidersController implements ProvidersApi, AdaptCounted {

    private final ObjectProvider<FactorService> factors;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptProvidersController(ObjectProvider<FactorService> factors) {
        this.factors = factors;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public ResponseEntity<?> list(HttpServletRequest request) {
        calls.hit("list");
        FactorService factorService = factors.getIfAvailable();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("password", true);
        body.put("providers", List.of());
        body.put("methods", List.of("credential", AdaptLoginCodeAuthProvider.TYPE));
        body.put("factorTypes", factorService == null ? List.of()
                : factorService.supportedTypes().stream().sorted().toList());
        body.put("servedBy", "adapt");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
