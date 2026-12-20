package dev.tsk.genericauth.extension.events;

import dev.tsk.auth.core.port.AuthEventPublisher;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.Objects;
import java.util.function.Supplier;

/**
 * The application's one {@link AuthEventPublisher}: hands every event to each {@link TskEventSink} that is switched on.
 *
 * <p>Why the application defines it: the library's own fallback publisher (a no-op) is registered by an
 * auto-configuration that Spring Boot processes before the notifications and Kafka modules, so their publishers back
 * off and events never reach them. A publisher declared by the application is always
 * seen first.
 *
 * <p>The sinks are looked up on the first event, not at start-up, so this bean never forces the stores behind them
 * to be created early. A sink that throws is logged and skipped: one broken channel must not stop the others or the
 * request that raised the event.
 */
public class TskEventFanOut implements AuthEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(TskEventFanOut.class);

    private final Supplier<List<TskEventSink>> sinkSource;
    private volatile List<TskEventSink> sinks;

    public TskEventFanOut(Supplier<List<TskEventSink>> sinkSource) {
        this.sinkSource = Objects.requireNonNull(sinkSource, "sinkSource");
    }

    @Override
    public void publish(AuthEvent event) {
        if (event == null) return;
        for (TskEventSink sink : sinks()) {
            try {
                sink.accept(event);
            } catch (RuntimeException e) {
                log.warn("[generic-auth] Event sink '{}' failed for {}: {}", sink.name(), event.type(), e.toString());
            }
        }
    }

    /** The sinks in use, resolved once. */
    public List<TskEventSink> sinks() {
        List<TskEventSink> current = sinks;
        if (current == null) {
            synchronized (this) {
                current = sinks;
                if (current == null) {
                    current = List.copyOf(sinkSource.get());
                    sinks = current;
                    log.info("[generic-auth] Auth events go to: {}",
                            current.isEmpty() ? "nothing (no sink is on)" : current.stream().map(TskEventSink::name).toList());
                }
            }
        }
        return current;
    }
}
