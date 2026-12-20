package dev.tsk.genericauth.extension.subscription;

import dev.tsk.auth.core.port.PlanCatalog;
import dev.tsk.auth.core.port.SubscriptionPort;
import jakarta.persistence.EntityManager;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * The {@code subscription} profile: plan-based limits (sessions per user, API keys per user) from the library's plans,
 * which live in the database and are managed with its plan admin API; the plan of each user comes from its {@code plan}
 * column. An application bean always wins over the library's own subscription port.
 */
@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(prefix = "tsk.auth.subscription", name = "enabled", havingValue = "true")
public class TskSubscriptionConfig {

    @Bean
    @ConditionalOnMissingBean(TskPlanResolver.class)
    TskPlanResolver tskPlanResolver(EntityManager entityManager) {
        return new TskUserPlanResolver(entityManager);
    }

    @Bean
    SubscriptionPort tskPlanSubscriptions(PlanCatalog catalog, TskPlanResolver plans) {
        return new TskPlanSubscriptions(catalog, plans);
    }
}
