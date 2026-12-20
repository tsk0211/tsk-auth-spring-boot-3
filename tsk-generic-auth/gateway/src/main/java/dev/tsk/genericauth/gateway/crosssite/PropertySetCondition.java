package dev.tsk.genericauth.gateway.crosssite;

import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.type.AnnotatedTypeMetadata;
import org.springframework.util.StringUtils;

/**
 * Matches when a property has a non-blank value. {@code @ConditionalOnProperty} is not enough here: the yml always
 * defines the property (as {@code ${ENV_VAR:}}), and an empty value would count as "present".
 */
abstract class PropertySetCondition implements Condition {

    /** The property that switches the bean on. */
    protected abstract String property();

    @Override
    public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
        return StringUtils.hasText(context.getEnvironment().getProperty(property()));
    }

    /** CORS is on when at least one origin is listed. */
    static final class CorsOrigins extends PropertySetCondition {
        @Override
        protected String property() { return "generic-auth.cross-site.allowed-origins"; }
    }

    /** The CSRF cookie is widened when a shared domain is set. */
    static final class CsrfCookieDomain extends PropertySetCondition {
        @Override
        protected String property() { return "generic-auth.cross-site.csrf-cookie-domain"; }
    }
}
