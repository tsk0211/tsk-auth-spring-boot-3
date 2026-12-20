package dev.tsk.genericauth.extension.events;

import dev.tsk.auth.core.port.AuthEventPublisher.AuthEvent;
import dev.tsk.auth.core.port.AuthEventPublisher.EventType;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

class TskEventFanOutTest {

    private static final AuthEvent LOGIN = AuthEvent.of(EventType.LOGIN_SUCCESS, "u1", "password", "198.18.0.1", "test", true);

    private static TskEventSink sink(String name, List<String> seen, boolean fail) {
        return new TskEventSink() {
            @Override
            public String name() {
                return name;
            }

            @Override
            public void accept(AuthEvent event) {
                seen.add(name + ":" + event.type());
                if (fail) throw new IllegalStateException("broken " + name);
            }
        };
    }

    @Test
    void every_sink_gets_every_event_even_when_one_fails() {
        List<String> seen = new ArrayList<>();
        TskEventFanOut fanOut = new TskEventFanOut(() -> List.of(sink("a", seen, true), sink("b", seen, false)));

        fanOut.publish(LOGIN);
        fanOut.publish(LOGIN);

        assertThat(seen).containsExactly("a:LOGIN_SUCCESS", "b:LOGIN_SUCCESS", "a:LOGIN_SUCCESS", "b:LOGIN_SUCCESS");
    }

    @Test
    void the_sinks_are_looked_up_once_on_first_use_and_a_null_event_is_ignored() {
        AtomicInteger lookups = new AtomicInteger();
        TskEventFanOut fanOut = new TskEventFanOut(() -> {
            lookups.incrementAndGet();
            return List.of();
        });
        assertThat(lookups).hasValue(0);

        fanOut.publish(null);
        assertThat(lookups).hasValue(0);
        fanOut.publish(LOGIN);
        fanOut.publish(LOGIN);
        assertThat(lookups).hasValue(1);
        assertThat(fanOut.sinks()).isEmpty();
    }
}
