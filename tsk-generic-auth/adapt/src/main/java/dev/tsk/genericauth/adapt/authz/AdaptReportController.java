package dev.tsk.genericauth.adapt.authz;

import dev.tsk.auth.spring.authorize.Authorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * The application's own endpoint, guarded with {@code @Authorize}: the library's aspect asks the application's
 * {@link AdaptPolicyEngine}, which lets only report readers in.
 */
@RestController
public class AdaptReportController {

    private final AdaptReportProvider reports;

    public AdaptReportController(AdaptReportProvider reports) {
        this.reports = reports;
    }

    @GetMapping("/adapt/reports")
    @Authorize(AdaptReportReaderRule.PERMISSION)
    public Map<String, Object> list() {
        return Map.of("reports", reports.search(""));
    }
}
