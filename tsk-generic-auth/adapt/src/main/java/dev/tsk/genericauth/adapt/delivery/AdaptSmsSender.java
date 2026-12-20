package dev.tsk.genericauth.adapt.delivery;

import dev.tsk.auth.core.port.SmsSender;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

/**
 * The application's {@link SmsSender}. The library's SMS second factor sends its codes through this bean instead of
 * its logging stub. A real one calls Twilio, SNS or a local gateway here.
 */
@Component
public class AdaptSmsSender implements SmsSender, AdaptCounted {

    public static final String CHANNEL = "SMS";

    private final AdaptOutbox outbox;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptSmsSender(AdaptOutbox outbox) {
        this.outbox = outbox;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public void send(String phoneNumber, String message) {
        calls.hit("send");
        outbox.add(CHANNEL, phoneNumber, null, message);
    }
}
