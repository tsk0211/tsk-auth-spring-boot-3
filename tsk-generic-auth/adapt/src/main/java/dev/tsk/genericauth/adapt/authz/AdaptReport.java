package dev.tsk.genericauth.adapt.authz;

import dev.tsk.auth.core.authz.resource.AuthResource;

/**
 * One of the application's reports. {@code @AuthResource} registers the {@code report} type with the library, so the
 * library's resource discovery endpoint asks {@link AdaptReportProvider} for instances of it.
 */
@AuthResource(AdaptReportProvider.TYPE)
public record AdaptReport(String id, String label) {
}
