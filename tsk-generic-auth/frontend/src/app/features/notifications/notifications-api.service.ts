import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { authPath, seg } from '../../core/api/auth-paths';
import { toQueryString } from '../../core/api/query-string';

/** One notification, as `auth-notifications` stores it. */
export interface NotificationView {
  id: string;
  eventType: string;
  message: string;
  severity?: string | null;
  read: boolean;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface NotificationPage {
  notifications: NotificationView[];
  /** Absent for `scope=platform`. */
  unreadCount?: number;
  limit: number;
  offset: number;
}

export interface NotificationPreferences {
  emailMinSeverity: string;
  usingDefault: boolean;
  defaultEmailMinSeverity: string;
  options: string[];
  criticalAlwaysEmailed: boolean;
  notice?: string;
}

export interface NotificationQuery {
  limit: number;
  offset: number;
  /** false: unread only; true: read only; undefined: both. */
  read?: boolean;
  /** "platform": announcements every signed-in user sees. */
  scope?: 'platform';
}

/** The signed-in user's notifications (`/notifications`) and the email opt-out (`/notifications/optouts`). */
@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private api = inject(ApiService);

  async list(query: NotificationQuery): Promise<NotificationPage> {
    const params: Record<string, unknown> = { limit: query.limit, offset: query.offset };
    if (query.read !== undefined) params['read'] = query.read;
    if (query.scope) params['scope'] = query.scope;
    const res = await this.api.get<any>(authPath('/notifications') + toQueryString(params));
    const body = res.body ?? {};
    return {
      notifications: Array.isArray(body.notifications) ? body.notifications : [],
      unreadCount: typeof body.unreadCount === 'number' ? body.unreadCount : undefined,
      limit: body.limit ?? query.limit,
      offset: body.offset ?? query.offset
    };
  }

  /** Only `{read: true}` exists; 404 when it is not the caller's. */
  async markRead(id: string): Promise<void> {
    await this.api.patch(authPath(`/notifications/${seg(id)}`), { read: true });
  }

  /** `PATCH /notifications?state=unread {read: true}` → `{message, count}`. */
  async markAllRead(): Promise<number> {
    const res = await this.api.patch<any>(authPath('/notifications?state=unread'), { read: true });
    return Number(res.body?.count ?? 0);
  }

  async preferences(): Promise<NotificationPreferences> {
    return (await this.api.get<NotificationPreferences>(authPath('/notifications/preferences'))).body as NotificationPreferences;
  }

  async setEmailMinSeverity(emailMinSeverity: string): Promise<NotificationPreferences> {
    const res = await this.api.put<NotificationPreferences>(authPath('/notifications/preferences'), { emailMinSeverity });
    return res.body as NotificationPreferences;
  }

  async resetPreferences(): Promise<NotificationPreferences> {
    return (await this.api.delete<NotificationPreferences>(authPath('/notifications/preferences'))).body as NotificationPreferences;
  }

  /** The unsubscribe link's token (from auth-mailer). 400 `{error: "invalid_token"}`. */
  async optOut(token: string): Promise<Record<string, unknown>> {
    return (await this.api.post<any>(authPath('/notifications/optouts'), { token })).body ?? {};
  }
}
