package dev.tsk.genericauth.extension.events;

import dev.tsk.auth.core.port.AuthEventPublisher.AuthEvent;

/**
 * One place auth events go: the in-app notification table, a Kafka topic, or anything an application adds.
 *
 * <p>A sink is deliberately NOT an {@code AuthEventPublisher} bean. The audit and mailer modules wrap every bean of that
 * type, so two publisher beans would audit and email every event twice. {@link TskEventFanOut} is the single publisher;
 * sinks plug into it.
 */
public interface TskEventSink {

    /** A short name for logs, such as "notifications" or "kafka". */
    String name();

    /** Takes one event. Must return quickly: do slow work on another thread. */
    void accept(AuthEvent event);
}
