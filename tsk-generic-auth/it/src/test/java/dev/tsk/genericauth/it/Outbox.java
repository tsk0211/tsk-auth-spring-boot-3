package dev.tsk.genericauth.it;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Reads the backend's dev outbox (GET /dev/outbox), where the app's capturing mail and SMS senders put every message
 * instead of delivering it. Mail is sent from a background queue, so reads wait a little.
 */
final class Outbox {

    /** A six-digit code on its own or after "code is:" (the OTP and invitation templates). */
    static final Pattern SIX_DIGITS = Pattern.compile("\\b(\\d{6})\\b");
    static final Pattern TOKEN = Pattern.compile("token=([A-Za-z0-9_\\-.~%]+)");

    private Outbox() {
    }

    /** The newest email to the address whose text contains the marker. */
    static String email(String to, String marker) {
        long deadline = System.currentTimeMillis() + 20_000;
        while (System.currentTimeMillis() < deadline) {
            JsonNode all = Client.gateway().anonymous("GET", "/dev/outbox", null).json();
            for (JsonNode e : all) {
                if ("EMAIL".equals(e.get("kind").asText()) && to.equals(e.get("to").asText())
                        && e.get("text").asText().contains(marker)) {
                    return e.get("text").asText();
                }
            }
            pause();
        }
        throw new AssertionError("No email to " + to + " containing '" + marker + "'");
    }

    /** How many emails to the address contain the marker right now. */
    static int count(String to, String marker) {
        int n = 0;
        for (JsonNode e : Client.gateway().anonymous("GET", "/dev/outbox", null).json()) {
            if ("EMAIL".equals(e.get("kind").asText()) && to.equals(e.get("to").asText())
                    && e.get("text").asText().contains(marker)) {
                n++;
            }
        }
        return n;
    }

    /** The first group of the pattern in the text; fails the test when it is not there. */
    static String find(Pattern p, String text) {
        Matcher m = p.matcher(text);
        assertThat(m.find()).as("pattern " + p + " in: " + text).isTrue();
        return m.group(1);
    }

    private static void pause() {
        try {
            Thread.sleep(300);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
    }
}
