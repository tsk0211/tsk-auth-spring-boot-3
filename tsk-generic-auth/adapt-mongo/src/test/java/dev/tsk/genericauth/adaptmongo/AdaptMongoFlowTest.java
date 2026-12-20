package dev.tsk.genericauth.adaptmongo;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;

import static org.assertj.core.api.Assertions.assertThat;

/** Sign-up, login, refresh and logout over HTTP, with every record kept in MongoDB. */
@AdaptMongoDatabaseTest
class AdaptMongoFlowTest {

    @LocalServerPort
    int port;

    @Autowired
    MongoTemplate mongo;

    @Test
    void signUpLoginRefreshAndLogoutWorkOnMongo() {
        AdaptMongoHttp c = new AdaptMongoHttp(port);
        String email = AdaptMongoHttp.uniqueEmail("flow");

        AdaptMongoHttp.Resp up = c.signUp(email, AdaptMongoHttp.PASSWORD);
        assertThat(up.status()).as(up.body()).isEqualTo(201);
        String userId = up.text("userId");
        assertThat(mongo.getDb().getName()).isEqualTo("tsk_adapt_mongo");
        assertThat(countById(userId)).as("the new account is a MongoDB document").isPositive();

        AdaptMongoHttp.Resp in = c.login(email, AdaptMongoHttp.PASSWORD);
        assertThat(in.status()).as(in.body()).isEqualTo(201);
        assertThat(c.userId).isEqualTo(userId);
        assertThat(countById(c.sessionId)).as("the session is a MongoDB document").isPositive();

        AdaptMongoHttp.Resp me = c.call("GET", "/v1/auth/accounts/" + userId, null);
        assertThat(me.status()).as(me.body()).isEqualTo(200);
        assertThat(me.text("email")).isEqualTo(email);

        AdaptMongoHttp.Resp refreshed = c.refresh();
        assertThat(refreshed.status()).as(refreshed.body()).isEqualTo(200);
        if (refreshed.text("accessToken") != null) c.accessToken = refreshed.text("accessToken");

        AdaptMongoHttp.Resp out = c.call("DELETE", "/v1/auth/sessions/" + c.sessionId, null);
        assertThat(out.status()).as(out.body()).isEqualTo(200);
        assertThat(c.refresh().status()).as("the session is gone").isIn(401, 403);
    }

    @Test
    void aWrongPasswordIsRefused() {
        AdaptMongoHttp c = new AdaptMongoHttp(port);
        String email = AdaptMongoHttp.uniqueEmail("wrong");
        assertThat(c.signUp(email, AdaptMongoHttp.PASSWORD).status()).isEqualTo(201);

        assertThat(c.login(email, "not-the-password-9").status()).isEqualTo(401);
    }

    /** How many documents, in any collection, have this id. */
    private long countById(String id) {
        long found = 0;
        for (String collection : mongo.getCollectionNames()) {
            found += mongo.count(Query.query(Criteria.where("_id").is(id)), collection);
        }
        return found;
    }
}
