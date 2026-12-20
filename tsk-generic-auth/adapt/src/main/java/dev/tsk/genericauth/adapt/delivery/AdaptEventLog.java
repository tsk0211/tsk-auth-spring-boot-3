package dev.tsk.genericauth.adapt.delivery;

import dev.tsk.auth.core.port.AuthEventPublisher.AuthEvent;
import dev.tsk.auth.core.port.AuthEventPublisher.EventType;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Where {@link AdaptEventPublisher} puts the events, standing in for the application's own bus. Kept apart from the
 * publisher because the library wraps the publisher bean (audit trail, mail alerts), so the publisher itself cannot
 * be looked up by its own class.
 */
@Component
public class AdaptEventLog implements AdaptCounted {

    private final List<AuthEvent> events = new CopyOnWriteArrayList<>();
    private final AdaptCalls calls = new AdaptCalls();

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    void add(AuthEvent event) {
        calls.hit(event.type().name());
        events.add(event);
    }

    /** Whether an event of {@code type} for {@code userId} was published. */
    public boolean published(EventType type, String userId) {
        return events.stream().anyMatch(e -> e.type() == type && userId.equals(e.userId()));
    }
}
