package dev.tsk.genericauth.adapt.authz;

import dev.tsk.auth.autoconfigure.controller.TskResourceDiscoveryController;
import dev.tsk.auth.core.authz.rebac.RelationshipPort;
import dev.tsk.auth.core.authz.rebac.ScopeHierarchyPort;
import dev.tsk.auth.core.authz.resource.ResourceProviderRegistry;
import dev.tsk.auth.core.authz.resource.ResourceRegistry;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Registers the library's resource discovery endpoint ({@code GET /v1/auth/authorization/resources}) explicitly. The
 * library declares it only when the resource registries already exist, but checks that before the module that
 * creates them has run, so on its own the endpoint never appears (finding A8 in README.md). Through it, the
 * administration screens reach {@link AdaptReportProvider}.
 */
@Configuration(proxyBeanMethods = false)
public class AdaptResourceDiscoveryConfiguration {

    @Bean
    public TskResourceDiscoveryController adaptResourceDiscoveryController(ResourceRegistry types,
                                                                           ResourceProviderRegistry providers,
                                                                           RelationshipPort relationships,
                                                                           ScopeHierarchyPort hierarchy) {
        return new TskResourceDiscoveryController(types, providers, relationships, hierarchy);
    }
}
