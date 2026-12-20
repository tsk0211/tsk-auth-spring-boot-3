package dev.tsk.genericauth.adapt.authz;

import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** The accounts that bought the reports licence: the data behind {@link AdaptReportReaderRule}. */
@Component
public class AdaptReportReaders {

    private final Set<String> readers = ConcurrentHashMap.newKeySet();

    /** Adds the account to the readers. */
    public void allow(String userId) {
        readers.add(userId);
    }

    boolean contains(String userId) {
        return userId != null && readers.contains(userId);
    }
}
