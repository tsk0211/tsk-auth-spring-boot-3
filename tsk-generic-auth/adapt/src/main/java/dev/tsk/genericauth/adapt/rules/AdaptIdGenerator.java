package dev.tsk.genericauth.adapt.rules;

import dev.tsk.auth.core.id.IdSpec;
import dev.tsk.auth.core.id.TskIdGenerator;
import dev.tsk.auth.core.port.IdGenerator;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Optional;

/**
 * The application's {@link IdGenerator}: every id the library assigns (users, sessions, logins in progress, keys)
 * comes from here, because the library's {@code IdAssigner} is built around this bean. It delegates to the library's
 * generator so ids keep their format; an application could return UUIDs or its own scheme instead.
 */
@Component
public class AdaptIdGenerator implements IdGenerator, AdaptCounted {

    private final IdGenerator delegate = new TskIdGenerator();
    private final AdaptCalls calls = new AdaptCalls();

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public String generate(IdSpec spec) {
        calls.hit("generate");
        return delegate.generate(spec);
    }

    @Override
    public boolean isValid(IdSpec spec, String id) {
        return delegate.isValid(spec, id);
    }

    @Override
    public Optional<Instant> createdAt(IdSpec spec, String id) {
        return delegate.createdAt(spec, id);
    }
}
