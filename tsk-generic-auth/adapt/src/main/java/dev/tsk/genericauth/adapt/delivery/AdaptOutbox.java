package dev.tsk.genericauth.adapt.delivery;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Where the application's senders put what they would deliver (a stand-in for an SMS or email provider), so tests can
 * read the codes. A real application calls its provider instead.
 */
@Component
public class AdaptOutbox {

    /** One delivered message. */
    public record Message(String channel, String to, String subject, String text) { }

    private final List<Message> messages = new CopyOnWriteArrayList<>();

    void add(String channel, String to, String subject, String text) {
        messages.add(new Message(channel, to, subject, text));
    }

    /** The newest message on {@code channel} to {@code to}, if any. */
    public Optional<Message> latest(String channel, String to) {
        for (int i = messages.size() - 1; i >= 0; i--) {
            Message m = messages.get(i);
            if (m.channel().equals(channel) && m.to().equalsIgnoreCase(to)) return Optional.of(m);
        }
        return Optional.empty();
    }

    /** How many messages went to {@code to} on {@code channel}. */
    public long count(String channel, String to) {
        return messages.stream().filter(m -> m.channel().equals(channel) && m.to().equalsIgnoreCase(to)).count();
    }
}
