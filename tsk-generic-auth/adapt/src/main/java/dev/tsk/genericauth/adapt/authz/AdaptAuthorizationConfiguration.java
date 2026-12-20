package dev.tsk.genericauth.adapt.authz;

import dev.tsk.auth.core.authz.engine.AuthorizationRule;
import org.springframework.beans.factory.ListableBeanFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

/**
 * Authorization: the application's policy engine around the library's rule chain (the {@code tskAuthorizationRules}
 * bean, which the library still registers) followed by the application's own rule.
 */
@Configuration(proxyBeanMethods = false)
public class AdaptAuthorizationConfiguration {

    static final String LIBRARY_RULES = "tskAuthorizationRules";

    @Bean
    @SuppressWarnings("unchecked")
    public AdaptPolicyEngine adaptPolicyEngine(ListableBeanFactory beans, AdaptReportReaders readers) {
        List<AuthorizationRule> libraryRules = beans.getBean(LIBRARY_RULES, List.class);
        return new AdaptPolicyEngine(libraryRules, List.of(new AdaptReportReaderRule(readers)));
    }
}
