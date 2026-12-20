package dev.tsk.genericauth.extension.events;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import dev.tsk.auth.core.id.IdAssigner;
import dev.tsk.auth.core.port.AuthEventPublisher;
import dev.tsk.auth.core.port.NotificationPort;
import dev.tsk.auth.core.port.SessionStore;
import dev.tsk.auth.kafka.KafkaAuthEventPublisher;
import dev.tsk.auth.notifications.publisher.DbNotificationEventPublisher;
import dev.tsk.auth.notifications.support.NotificationFilter;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.core.KafkaTemplate;

import java.util.concurrent.Executor;

/**
 * Where auth events go. One publisher ({@link TskEventFanOut}) and one sink per channel, each switched by configuration:
 *
 * <pre>
 *   tsk.auth.notifications.enabled=true  and  tsk.auth.kafka.enabled=false   events are stored as notifications (default)
 *   tsk.auth.kafka.enabled=true            (profile "kafka")              events go to Kafka; the notifications module
 *                                                                          reads the topic and stores them
 * </pre>
 *
 * The audit trail and the event emails need no sink: those modules wrap the publisher itself.
 */
@Configuration(proxyBeanMethods = false)
public class TskEventPublishingConfig {

    @Bean
    AuthEventPublisher tskEventFanOut(ObjectProvider<TskEventSink> sinks) {
        return new TskEventFanOut(() -> sinks.orderedStream().toList());
    }

    /** In-app notifications written straight to PostgreSQL. Off in Kafka mode, where the topic's listener stores them. */
    @Bean
    @ConditionalOnExpression("${tsk.auth.notifications.enabled:false} and !${tsk.auth.kafka.enabled:false}")
    TskEventSink tskNotificationSink(NotificationPort notifications, SessionStore sessions,
                                     @Qualifier("tskAuthNotificationExecutor") Executor executor,
                                     NotificationFilter filter, ObjectProvider<IdAssigner> ids) {
        DbNotificationEventPublisher store = new DbNotificationEventPublisher(notifications, sessions, executor, filter);
        ids.ifAvailable(store::setIds);
        return new TskNotificationSink(store);
    }

    /** Auth events to Kafka (profile "kafka"). The template is the one auth-kafka-producer registers. */
    @Configuration(proxyBeanMethods = false)
    @ConditionalOnProperty(prefix = "tsk.auth.kafka", name = "enabled", havingValue = "true")
    static class KafkaSinkConfig {

        @Bean
        TskEventSink tskKafkaSink(@Qualifier("tskAuthKafkaTemplate") KafkaTemplate<String, String> template,
                                  ObjectMapper objectMapper, ObjectProvider<IdAssigner> ids,
                                  @Value("${tsk.auth.kafka.topic:auth-events}") String topic,
                                  @Value("${spring.application.name:tsk-auth}") String appName) {
            // A copy: the shared mapper's settings stay as the rest of the application expects them.
            ObjectMapper mapper = objectMapper.copy().disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
            KafkaAuthEventPublisher kafka = new KafkaAuthEventPublisher(template, mapper, topic, "tsk-auth:" + appName);
            ids.ifAvailable(kafka::setIds);
            return new TskKafkaSink(kafka);
        }
    }
}
