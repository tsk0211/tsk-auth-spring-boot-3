package dev.tsk.genericauth.it;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Brute-force protection, with the library's defaults: 5 failed sign-ins from one address lock that address out of
 * that account for 15 minutes; 10 failed sign-ins in an hour from anywhere lock the account itself, on every device,
 * until its owner enters a 6-digit code that is emailed to them, resets the password, or an administrator unlocks it.
 * Each {@link Client} calls from its own address, so "another address" is simply another Client.
 */
class LockoutIT extends StackTest {

    static final String ADDRESS_LOCKED = "Too many failed attempts. Try again in 15 minutes.";
    static final String ACCOUNT_LOCKED = "This account is locked after too many failed sign-ins. "
            + "Enter the code we emailed you to unlock it.";

    private static Client.Resp fail(Client from, String email) {
        Client.Resp r = from.login(email, "wrong-password-0");
        assertThat(r.status()).isEqualTo(401);
        return r;
    }

    /** Ten failures: five from each of two addresses (the fifth from one address locks only that address). */
    private static void lockAccount(String email) {
        for (int round = 0; round < 2; round++) {
            Client attacker = Client.gateway();
            for (int i = 0; i < 5; i++) {
                fail(attacker, email);
            }
        }
    }

    private static String unlockCode(String email) {
        return Outbox.find(Outbox.SIX_DIGITS, Outbox.email(email, "code is"));
    }

    @Test
    void L1_five_failures_from_one_address_lock_that_address_only() {
        Client victim = Client.newUser("l1");
        Client attacker = Client.gateway();
        for (int i = 0; i < 5; i++) {
            fail(attacker, victim.email);
        }
        Client.Resp right = attacker.login(victim.email, Client.PASSWORD);
        assertThat(right.status()).as("even the right password, from that address").isEqualTo(401);
        assertThat(right.text("message")).isEqualTo(ADDRESS_LOCKED);

        assertThat(Client.gateway().login(victim.email, Client.PASSWORD).status())
                .as("the owner, from another address").isEqualTo(201);
    }

    @Test
    void L2_ten_failures_lock_the_account_everywhere_until_the_emailed_code_is_entered() {
        Client victim = Client.newUser("l2");
        lockAccount(victim.email);

        Client elsewhere = Client.gateway();
        Client.Resp refused = elsewhere.login(victim.email, Client.PASSWORD);
        assertThat(refused.status()).isEqualTo(401);
        assertThat(refused.text("message")).isEqualTo(ACCOUNT_LOCKED);

        String code = unlockCode(victim.email);
        String wrong = "000000".equals(code) ? "111111" : "000000";
        assertThat(elsewhere.anonymous("POST", "/v1/auth/account-unlocks/confirmations",
                map("email", victim.email, "code", wrong)).status()).isEqualTo(400);

        Client.Resp unlocked = elsewhere.anonymous("POST", "/v1/auth/account-unlocks/confirmations",
                map("email", victim.email, "code", code));
        assertThat(unlocked.status()).as(unlocked.body()).isEqualTo(200);
        assertThat(elsewhere.login(victim.email, Client.PASSWORD).status()).isEqualTo(201);
        assertThat(elsewhere.anonymous("POST", "/v1/auth/account-unlocks/confirmations",
                map("email", victim.email, "code", code)).status()).as("a code works once").isEqualTo(400);
    }

    @Test
    void L3_a_new_code_can_be_asked_for_and_the_answer_never_says_whether_an_account_exists() {
        Client victim = Client.newUser("l3");
        lockAccount(victim.email);
        unlockCode(victim.email);   // the code sent when it locked

        Client c = Client.gateway();
        Client.Resp again = c.anonymous("POST", "/v1/auth/account-unlocks", map("email", victim.email));
        Client.Resp nobody = c.anonymous("POST", "/v1/auth/account-unlocks", map("email", Client.uniqueEmail("l3-nobody")));
        assertThat(again.status()).isEqualTo(202).isEqualTo(nobody.status());
        assertThat(again.body()).isEqualTo(nobody.body());

        long deadline = System.currentTimeMillis() + 15_000;
        while (Outbox.count(victim.email, "code is") < 2 && System.currentTimeMillis() < deadline) {
            sleep();
        }
        assertThat(Outbox.count(victim.email, "code is")).as("a second code was sent").isGreaterThanOrEqualTo(2);
        Client.Resp ok = c.anonymous("POST", "/v1/auth/account-unlocks/confirmations",
                map("email", victim.email, "code", unlockCode(victim.email)));
        assertThat(ok.status()).as("the newest code works").isEqualTo(200);
    }

    @Test
    void L4_a_password_reset_also_unlocks_the_account() {
        Client victim = Client.newUser("l4");
        lockAccount(victim.email);

        Client c = Client.gateway();
        assertThat(c.anonymous("POST", "/v1/auth/recoveries", map("email", victim.email)).status()).isEqualTo(202);
        String token = Outbox.find(Outbox.TOKEN, Outbox.email(victim.email, "reset the password"));
        assertThat(c.anonymous("POST", "/v1/auth/recoveries/confirmations",
                map("token", token, "newPassword", "after-the-lock-42")).status()).isEqualTo(200);
        assertThat(c.login(victim.email, "after-the-lock-42").status()).isEqualTo(201);
    }

    @Test
    void L5_an_administrator_can_unlock_the_account() {
        Client victim = Client.newUser("l5");
        lockAccount(victim.email);
        assertThat(Client.gateway().login(victim.email, Client.PASSWORD).text("message")).isEqualTo(ACCOUNT_LOCKED);

        Client.Resp active = Client.owner().call("PUT", "/v1/auth/admin/users/" + victim.userId + "/status",
                map("status", "ACTIVE"));
        assertThat(active.status()).as(active.body()).isEqualTo(200);
        assertThat(Client.gateway().login(victim.email, Client.PASSWORD).status()).isEqualTo(201);
    }

    private static void sleep() {
        try {
            Thread.sleep(300);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
