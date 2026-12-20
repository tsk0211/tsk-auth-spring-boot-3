package dev.tsk.genericauth.extension.subscription;

/**
 * Says which subscription plan a user is on. The only thing the application has to know about its billing: swap this
 * bean for one that asks a billing service, and nothing else changes.
 */
public interface TskPlanResolver {

    /** The plan code, as an admin created it ("free", "pro"), or {@code null} when the user is unknown. */
    String planIdFor(String userId);
}
