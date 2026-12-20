package dev.tsk.genericauth.adapt.authz;

import dev.tsk.auth.core.authz.resource.ResourceProvider;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Locale;

/**
 * The application's {@link ResourceProvider} for its {@code report} resources: the admin screens use it to search
 * for a report when an administrator grants access to one. The library's registry picks up every such bean.
 */
@Component
public class AdaptReportProvider implements ResourceProvider, AdaptCounted {

    public static final String TYPE = "report";

    private static final List<AdaptReport> REPORTS = List.of(
            new AdaptReport("rp_sales_q1", "Sales, first quarter"),
            new AdaptReport("rp_sales_q2", "Sales, second quarter"),
            new AdaptReport("rp_churn", "Customer churn"));

    private final AdaptCalls calls = new AdaptCalls();

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public String resourceType() {
        return TYPE;
    }

    @Override
    public List<DiscoveredResource> search(String search) {
        calls.hit("search");
        String needle = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        return REPORTS.stream().filter(r -> r.label().toLowerCase(Locale.ROOT).contains(needle))
                .map(r -> new DiscoveredResource(r.id(), r.label())).toList();
    }
}
