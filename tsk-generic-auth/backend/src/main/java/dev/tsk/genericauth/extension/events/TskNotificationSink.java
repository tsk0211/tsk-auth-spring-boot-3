package dev.tsk.genericauth.extension.events;

import dev.tsk.auth.core.port.AuthEventPublisher;
import dev.tsk.auth.core.port.AuthEventPublisher.AuthEvent;

import java.util.Objects;

/**
 * Stores events as in-app notifications (auth-notifications), straight into the database. The module's own
 * {@code DbNotificationEventPublisher} does the work, in the background; this only plugs it into the fan-out.
 */
public class TskNotificationSink implements TskEventSink {

    private final AuthEventPublisher store;

    /** @param store the module's database publisher, created by the configuration, never registered as a bean */
    public TskNotificationSink(AuthEventPublisher store) {
        this.store = Objects.requireNonNull(store, "store");
    }

    @Override
    public String name() {
        return "notifications";
    }

    @Override
    public void accept(AuthEvent event) {
        store.publish(event);
    }
}
