package dev.tsk.genericauth.adapt.delivery;

import dev.tsk.email.message.EmailMessage;
import dev.tsk.email.sender.EmailSender;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

/**
 * The application's mail transport ({@link EmailSender} from tsk-email). Verification, recovery and alert emails go
 * through this bean instead of SMTP. A real one calls SES, SendGrid or Postmark here.
 */
@Component
public class AdaptEmailSender implements EmailSender, AdaptCounted {

    public static final String CHANNEL = "EMAIL";

    private final AdaptOutbox outbox;
    private final AdaptCalls calls = new AdaptCalls();

    public AdaptEmailSender(AdaptOutbox outbox) {
        this.outbox = outbox;
    }

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public void send(EmailMessage message) {
        calls.hit("send");
        outbox.add(CHANNEL, message.primaryRecipient(), message.subject(), message.text());
    }

    @Override
    public String name() {
        return "adapt";
    }
}
