package dev.tsk.genericauth.adapt;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The application starts with all of its replacements in place: had any of them clashed with a library bean
 * ("expected single matching bean but found 2") or been refused as an override, the context would not load.
 */
@AdaptDatabaseTest
class AdaptStartupTest {

    @Autowired
    ApplicationContext context;

    @Test
    void startsWithEveryReplacementAndNoDuplicateBeans() {
        assertThat(context.getBeanDefinitionCount()).isPositive();
        assertThat(context.getBeansOfType(AdaptApplication.class)).hasSize(1);
    }
}
