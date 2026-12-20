package dev.tsk.genericauth.adapt.delivery;

import dev.tsk.auth.core.model.AuthNotification;
import dev.tsk.auth.core.port.NotificationPort;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.stream.Stream;

/**
 * The application's {@link NotificationPort}: the in-app notification inbox, kept in memory here instead of the
 * library's JPA table. The library's {@code /notifications} endpoints read and update it through this interface.
 */
@Component
public class AdaptNotificationStore implements NotificationPort, AdaptCounted {

    private final List<AuthNotification> rows = new CopyOnWriteArrayList<>();
    private final AdaptCalls calls = new AdaptCalls();

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public void store(AuthNotification notification) {
        calls.hit("store");
        if (notification.getId() == null) notification.setId("nt_" + UUID.randomUUID());
        rows.add(notification);
    }

    @Override
    public List<AuthNotification> getUserNotifications(String userId, Boolean readFilter, int limit, int offset) {
        calls.hit("getUserNotifications");
        return newestFirst(rows.stream().filter(n -> Objects.equals(n.getUserId(), userId))
                .filter(n -> readFilter == null || n.isRead() == readFilter), limit, offset);
    }

    @Override
    public List<AuthNotification> getPlatformNotifications(int limit, int offset) {
        calls.hit("getPlatformNotifications");
        return newestFirst(rows.stream().filter(n -> n.getUserId() == null), limit, offset);
    }

    @Override
    public boolean markAsRead(String notificationId, String userId) {
        calls.hit("markAsRead");
        for (AuthNotification n : rows) {
            if (n.getId().equals(notificationId) && Objects.equals(n.getUserId(), userId)) {
                n.setRead(true);
                return true;
            }
        }
        return false;
    }

    @Override
    public int markAllAsRead(String userId) {
        calls.hit("markAllAsRead");
        int changed = 0;
        for (AuthNotification n : rows) {
            if (Objects.equals(n.getUserId(), userId) && !n.isRead()) {
                n.setRead(true);
                changed++;
            }
        }
        return changed;
    }

    @Override
    public long countUnread(String userId) {
        calls.hit("countUnread");
        return rows.stream().filter(n -> Objects.equals(n.getUserId(), userId) && !n.isRead()).count();
    }

    private static List<AuthNotification> newestFirst(Stream<AuthNotification> rows, int limit, int offset) {
        Comparator<AuthNotification> byTime = Comparator.comparing(AuthNotification::getCreatedAt,
                Comparator.nullsFirst(Comparator.naturalOrder()));
        return rows.sorted(byTime.reversed()).skip(Math.max(0, offset)).limit(Math.max(0, limit)).toList();
    }
}
