package dev.tsk.genericauth.adapt.delivery;

import dev.tsk.auth.core.port.AuthEventPublisher;
import org.springframework.stereotype.Component;

/**
 * The application's {@link AuthEventPublisher}, in place of the library's Kafka publisher (which is on the classpath
 * and switched on, and steps aside) and its database-notification publisher. A real one would write to the
 * application's own bus (SQS, RabbitMQ, an outbox table). The library still wraps it with the audit trail and the
 * mail alerts, which add to it and never replace it. The events go to {@link AdaptEventLog}.
 */
@Component
public class AdaptEventPublisher implements AuthEventPublisher {

    private final AdaptEventLog log;

    public AdaptEventPublisher(AdaptEventLog log) {
        this.log = log;
    }

    @Override
    public void publish(AuthEvent event) {
        log.add(event);
    }
}
