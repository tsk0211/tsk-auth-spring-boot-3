package dev.tsk.genericauth.adapt;

import dev.tsk.auth.core.port.AuthEventPublisher.EventType;
import dev.tsk.genericauth.adapt.delivery.AdaptEmailSender;
import dev.tsk.genericauth.adapt.delivery.AdaptEventLog;
import dev.tsk.genericauth.adapt.delivery.AdaptOutbox;
import dev.tsk.genericauth.adapt.rules.AdaptEmailAddressPolicy;
import dev.tsk.genericauth.adapt.rules.AdaptIdGenerator;
import dev.tsk.genericauth.adapt.rules.AdaptPasswordPolicy;
import dev.tsk.genericauth.adapt.rules.AdaptWelcomeList;
import dev.tsk.genericauth.adapt.rules.AdaptRegistrationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/** Sign-up over HTTP runs the application's password policy, email policy, id generator, hook and mail sender. */
@AdaptDatabaseTest
class AdaptSignUpFlowTest {

    @LocalServerPort
    int port;

    @Autowired AdaptPasswordPolicy passwordPolicy;
    @Autowired AdaptWelcomeList welcomed;
    @Autowired AdaptEmailAddressPolicy emailPolicy;
    @Autowired AdaptIdGenerator ids;
    @Autowired AdaptOutbox outbox;
    @Autowired AdaptEventLog events;

    @Test
    void thePasswordPolicyRefusesAPasswordWithoutADigit() {
        long checks = passwordPolicy.calls().count("check");
        AdaptHttp.Resp r = new AdaptHttp(port).signUp(AdaptHttp.uniqueEmail("nodigit"), "a-long-password-only");

        assertThat(r.status()).as(r.body()).isEqualTo(400);
        assertThat(r.body()).contains(AdaptPasswordPolicy.NEEDS_DIGIT_MESSAGE);
        assertThat(passwordPolicy.calls().count("check")).isGreaterThan(checks);
    }

    @Test
    void theEmailPolicyRefusesADomainTheAppDoesNotAccept() {
        long permits = emailPolicy.calls().count("permits");
        AdaptHttp.Resp r = new AdaptHttp(port).signUp("someone@throwaway.adapt.test", AdaptHttp.PASSWORD);

        assertThat(r.status()).as(r.body()).isEqualTo(400);
        assertThat(r.text("message")).isEqualTo(AdaptRegistrationService.REFUSED);
        assertThat(emailPolicy.calls().count("permits")).isGreaterThan(permits);
    }

    @Test
    void anAcceptedSignUpRunsTheHookTheIdGeneratorAndTheMailSender() {
        long checks = passwordPolicy.calls().count("check");
        long generated = ids.calls().count("generate");
        String email = AdaptHttp.uniqueEmail("signup");

        AdaptHttp.Resp r = new AdaptHttp(port).signUp(email, AdaptHttp.PASSWORD);

        assertThat(r.status()).as(r.body()).isEqualTo(201);
        String userId = r.text("userId");
        assertThat(passwordPolicy.calls().count("check")).isGreaterThan(checks);
        assertThat(welcomed.welcomed(email)).as("AdaptPostRegistrationHook ran").isTrue();
        assertThat(ids.calls().count("generate")).as("the user's id came from AdaptIdGenerator").isGreaterThan(generated);
        assertThat(events.published(EventType.USER_CREATED, userId)).isTrue();
        await().atMost(Duration.ofSeconds(10)).untilAsserted(() ->
                assertThat(outbox.latest(AdaptEmailSender.CHANNEL, email)).as("verification email").isPresent());
    }
}
