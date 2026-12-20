package dev.tsk.genericauth.adapt;

import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory;
import org.springframework.context.ConfigurableApplicationContext;

import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Reads which class each bean was <em>declared</em> as. The library wraps some application beans after creating
 * them (the audit trail around the event publisher, email verification around the post-registration hook), so the
 * object's runtime class is not the right thing to look at; the bean definition is.
 */
final class AdaptSwaps {

    private final ConfigurableListableBeanFactory beans;

    AdaptSwaps(ConfigurableApplicationContext context) {
        this.beans = context.getBeanFactory();
    }

    /**
     * Asserts that the bean the library gets when it asks for {@code port} was declared by the application as
     * {@code appClass}, and that no bean declared exactly as one of {@code libraryClasses} exists.
     */
    void assertSwapped(Class<?> port, Class<?> appClass, Class<?>... libraryClasses) {
        String chosen = injectedName(port);
        assertThat(declared(chosen)).as("the %s that is injected", port.getSimpleName()).isEqualTo(appClass);
        for (Class<?> library : libraryClasses) {
            assertThat(namesDeclaredAs(library)).as("beans declared as the library's %s", library.getSimpleName())
                    .isEmpty();
        }
    }

    /** Asserts that no bean of this name was registered (for library beans whose class is not public). */
    void assertAbsent(String libraryBeanName) {
        assertThat(beans.containsBeanDefinition(libraryBeanName)).as("library bean %s", libraryBeanName).isFalse();
    }

    /** The name of the bean Spring injects for {@code type}: the only one, or the primary one. */
    String injectedName(Class<?> type) {
        String[] names = beans.getBeanNamesForType(type, true, false);
        assertThat(names).as("beans of %s", type.getSimpleName()).isNotEmpty();
        if (names.length == 1) return names[0];
        List<String> primary = Arrays.stream(names).filter(n -> beans.getMergedBeanDefinition(n).isPrimary()).toList();
        assertThat(primary).as("primary beans among %s", Arrays.toString(names)).hasSize(1);
        return primary.get(0);
    }

    /** The class a bean was declared as: its factory method's return type, or its class. */
    Class<?> declared(String name) {
        BeanDefinition definition = beans.getMergedBeanDefinition(name);
        Class<?> declared = definition.getResolvableType().resolve();
        return declared != null && !declared.isInterface() ? declared : beans.getType(name, false);
    }

    private List<String> namesDeclaredAs(Class<?> type) {
        return Arrays.stream(beans.getBeanNamesForType(type, true, false))
                .filter(n -> type.equals(declared(n)))
                .toList();
    }
}
