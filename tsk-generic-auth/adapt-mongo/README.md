# TSK Generic Auth: adapt-mongo

The same library with its whole storage moved from JPA/PostgreSQL to MongoDB. The swap is a dependency change:
`auth-adapter-mongo` and `spring-boot-starter-data-mongodb` in place of `auth-adapter-jpa` and
`spring-boot-starter-data-jpa`. There is no JPA, JDBC or Flyway on the classpath, and no store is written by hand.

| Interface | Implementation in use | Proven by |
|---|---|---|
| `UserStore` | `GenericMongoUserStore` | `AdaptMongoStoresContextTest` |
| `CredentialStore` | `MongoCredentialStore` | `AdaptMongoStoresContextTest` |
| `SessionStore` | `MongoSessionStore` | `AdaptMongoStoresContextTest`, `AdaptMongoFlowTest` |
| `AuthStateStore` | `MongoAuthStateStore` | `AdaptMongoStoresContextTest` |
| `FactorStore` | `MongoFactorStore` | `AdaptMongoStoresContextTest` |
| `SigningKeyStore` | `MongoSigningKeyStore` | `AdaptMongoStoresContextTest` |
| `RolePermissionPort` | `MongoRolePermissionStore` | `AdaptMongoStoresContextTest` |
| `RelationshipPort` | `MongoRelationshipStore` | `AdaptMongoStoresContextTest` |

`AdaptMongoStoresContextTest` also checks that JPA, JDBC and Flyway are absent and that there is no `DataSource`.
`AdaptMongoFlowTest` signs up, logs in, refreshes and logs out over HTTP, and checks that the account and the session
are MongoDB documents.

## Finding

- **M1. AspectJ has to be declared.** The library's `@Authorize` aspect needs AspectJ. A JPA application gets it through
  `spring-boot-starter-data-jpa`; without JPA, start-up fails with `NoClassDefFoundError:
  org/aspectj/lang/annotation/Pointcut` until `spring-boot-starter-aop` is added, as this pom does.

## Running

Tests need MongoDB and are skipped without it:

```
TSK_GA_MONGO_URI=mongodb://localhost:27017/tsk_ga_test mvn -f tsk-generic-auth/adapt-mongo/pom.xml test
```

The application always uses the database `tsk_adapt_mongo`, whatever the URI names. If `TSK_GA_MONGO_URI` is set and
MongoDB cannot be reached, start-up (which creates the library's indexes) fails and so do the tests. To run the
application itself, also set `TSK_MASTER_SECRET` and `OWNER_PASSWORD` (port 8091).
