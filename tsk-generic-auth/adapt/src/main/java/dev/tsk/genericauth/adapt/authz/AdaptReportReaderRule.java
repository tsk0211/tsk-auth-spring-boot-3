package dev.tsk.genericauth.adapt.authz;

import dev.tsk.auth.core.authz.engine.AuthorizationContext;
import dev.tsk.auth.core.authz.engine.AuthorizationRule;
import dev.tsk.auth.core.authz.engine.EvaluationState;
import dev.tsk.auth.core.authz.engine.RuleVerdict;
import dev.tsk.auth.core.authz.rbac.Permission;

/**
 * An {@link AuthorizationRule} of the application's own: accounts in {@link AdaptReportReaders} may
 * {@value #PERMISSION}, whatever their roles say (a licence bought outside the role system).
 *
 * <p>Not a Spring bean: the library's default engine takes its rules from the one bean named
 * {@code tskAuthorizationRules}, so a rule declared as a bean of its own is never consulted (finding A5 in
 * README.md). {@link AdaptPolicyEngine} adds this rule after the library's rules, because the library's attribute
 * rule refuses a grant that no relationship explains.
 */
public class AdaptReportReaderRule implements AuthorizationRule {

    public static final String PERMISSION = "report:read";
    private static final Permission READ = Permission.parse(PERMISSION);

    private final AdaptReportReaders readers;

    public AdaptReportReaderRule(AdaptReportReaders readers) {
        this.readers = readers;
    }

    @Override
    public RuleVerdict evaluate(AuthorizationContext ctx, EvaluationState state) {
        if (READ.matches(ctx.permission()) && ctx.principal() != null && readers.contains(ctx.principal().principalId())) {
            state.grant(READ);
        }
        return RuleVerdict.cont();
    }
}
