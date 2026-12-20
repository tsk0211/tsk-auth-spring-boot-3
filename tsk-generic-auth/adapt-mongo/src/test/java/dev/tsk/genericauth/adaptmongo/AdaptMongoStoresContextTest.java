package dev.tsk.genericauth.adaptmongo;

import dev.tsk.auth.adapter.mongo.store.GenericMongoUserStore;
import dev.tsk.auth.adapter.mongo.store.MongoAuthStateStore;
import dev.tsk.auth.adapter.mongo.store.MongoCredentialStore;
import dev.tsk.auth.adapter.mongo.store.MongoFactorStore;
import dev.tsk.auth.adapter.mongo.store.MongoRelationshipStore;
import dev.tsk.auth.adapter.mongo.store.MongoRolePermissionStore;
import dev.tsk.auth.adapter.mongo.store.MongoSessionStore;
import dev.tsk.auth.adapter.mongo.store.MongoSigningKeyStore;
import dev.tsk.auth.core.authz.rebac.RelationshipPort;
import dev.tsk.auth.core.authz.rbac.RolePermissionPort;
import dev.tsk.auth.core.port.AuthStateStore;
import dev.tsk.auth.core.port.CredentialStore;
import dev.tsk.auth.core.port.FactorStore;
import dev.tsk.auth.core.port.SessionStore;
import dev.tsk.auth.core.port.SigningKeyStore;
import dev.tsk.auth.core.port.UserStore;
import org.junit.jupiter.api.Test;
import dev.tsk.auth.autoconfigure.bloom.BloomFilteredUserStore;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.util.ClassUtils;

import static org.assertj.core.api.Assertions.assertThat;

/** Every store the library uses is the Mongo adapter's, and nothing of JPA or JDBC is on the classpath. */
@AdaptMongoDatabaseTest
class AdaptMongoStoresContextTest {

    @Autowired
    ApplicationContext context;

    @Test
    void theLibraryStoresEverythingInMongo() {
        // the library wraps every user store in its username filter; the store underneath is the one that counts
        UserStore users = context.getBean(UserStore.class);
        if (users instanceof BloomFilteredUserStore filtered) users = filtered.delegate();
        assertThat(users).isInstanceOf(GenericMongoUserStore.class);
        assertThat(context.getBean(CredentialStore.class)).isInstanceOf(MongoCredentialStore.class);
        assertThat(context.getBean(SessionStore.class)).isInstanceOf(MongoSessionStore.class);
        assertThat(context.getBean(AuthStateStore.class)).isInstanceOf(MongoAuthStateStore.class);
        assertThat(context.getBean(FactorStore.class)).isInstanceOf(MongoFactorStore.class);
        assertThat(context.getBean(SigningKeyStore.class)).isInstanceOf(MongoSigningKeyStore.class);
        assertThat(context.getBean(RolePermissionPort.class)).isInstanceOf(MongoRolePermissionStore.class);
        assertThat(context.getBean(RelationshipPort.class)).isInstanceOf(MongoRelationshipStore.class);
    }

    @Test
    void noJpaNoJdbcNoFlyway() {
        ClassLoader loader = getClass().getClassLoader();
        assertThat(ClassUtils.isPresent("jakarta.persistence.EntityManager", loader)).isFalse();
        assertThat(ClassUtils.isPresent("org.springframework.jdbc.core.JdbcTemplate", loader)).isFalse();
        assertThat(ClassUtils.isPresent("org.flywaydb.core.Flyway", loader)).isFalse();
        assertThat(context.getBeanNamesForType(javax.sql.DataSource.class)).isEmpty();
    }
}
