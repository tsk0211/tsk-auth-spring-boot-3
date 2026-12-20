package dev.tsk.genericauth.extension.events;

import dev.tsk.auth.core.port.AuthEventPublisher;
import dev.tsk.auth.core.port.AuthEventPublisher.AuthEvent;

import java.util.Objects;

/**
 * Sends events to a Kafka topic (auth-kafka-producer). With the {@code kafka} profile, the notifications module reads
 * that topic back and stores the notifications, so the database sink is off in that mode.
 */
public class TskKafkaSink implements TskEventSink {

    private final AuthEventPublisher kafka;

    /** @param kafka the module's Kafka publisher, created by the configuration, never registered as a bean */
    public TskKafkaSink(AuthEventPublisher kafka) {
        this.kafka = Objects.requireNonNull(kafka, "kafka");
    }

    @Override
    public String name() {
        return "kafka";
    }

    @Override
    public void accept(AuthEvent event) {
        kafka.publish(event);
    }
}
