package dev.tsk.genericauth.dev;

import dev.tsk.email.message.EmailMessage;
import dev.tsk.email.sender.EmailSender;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * HOW TO PLUG IN A MAIL TRANSPORT.
 *
 * <p>{@code tsk.email.provider} is {@code NONE} (drop everything) or {@code SMTP} (standard {@code spring.mail.*}
 * settings). To use anything else, register your own {@link EmailSender} bean; the library uses it in place of its
 * own. This app's version keeps the message in {@link DevOutbox} so verification and recovery links can be read
 * from {@code GET /dev/outbox}.
 */
@Component
@ConditionalOnProperty(name = "generic-auth.dev-outbox.enabled", havingValue = "true")
public class CapturingEmailSender implements EmailSender {

    private static final Logger log = LoggerFactory.getLogger(CapturingEmailSender.class);

    private final DevOutbox outbox;

    public CapturingEmailSender(DevOutbox outbox) {
        this.outbox = outbox;
    }

    @Override
    public void send(EmailMessage message) {
        log.warn("[generic-auth] email to {}: {}", message.primaryRecipient(), message.subject());
        outbox.add("EMAIL", message.primaryRecipient(), message.subject(), message.text());
    }

    @Override
    public String name() {
        return "capture";
    }
}
