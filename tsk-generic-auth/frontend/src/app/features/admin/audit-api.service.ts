import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { authPath, seg } from '../../core/api/auth-paths';
import { toQueryString } from '../../core/api/query-string';

/** One audit entry (auth-core's AuditEntry). */
export interface AuditEntryView {
  id: string;
  occurredAt: string;
  type: string;
  severity?: string;
  userId?: string;
  ipAddress?: string;
  outcome?: string;
  actorId?: string;
  action?: string;
  subjectType?: string;
  subjectId?: string;
  metadata?: Record<string, string>;
  changes?: unknown[];
}

export interface AuditPage {
  items: AuditEntryView[];
  page: number;
  size: number;
  total: number;
  totalPages: number;
}

/** The search filters every audit route takes; all optional. `from` is inclusive, `to` exclusive (ISO-8601). */
export interface AuditFilters {
  type?: string;
  userId?: string;
  actor?: string;
  action?: string;
  subjectType?: string;
  subjectId?: string;
  scope?: string;
  outcome?: string;
  from?: string;
  to?: string;
}

/** `GET /admin/audit/access`: the roles a person held at a past moment, replayed from grants and revocations. */
export interface AccessAtView {
  userId: string;
  at: string;
  roles: Record<string, unknown>[];
  eventsReplayed: number;
  note?: string;
}

/** The audit trail (auth-audit): search, one person, export, and access at a moment. Needs system:audit. */
@Injectable({ providedIn: 'root' })
export class AuditApi {
  private api = inject(ApiService);

  async search(filters: AuditFilters, page: number, size: number): Promise<AuditPage> {
    return this.page(authPath('/admin/audit') + toQueryString({ ...filters, page, size }), page, size);
  }

  /** `as`: actor (what they did), subject (what was done to them) or any. */
  async forUser(userId: string, as: 'any' | 'actor' | 'subject', page: number, size: number, from?: string, to?: string): Promise<AuditPage> {
    return this.page(authPath(`/admin/audit/users/${seg(userId)}`) + toQueryString({ as, from, to, page, size }), page, size);
  }

  /** CSV or NDJSON text. Needs system:audit-export. */
  async export(format: 'csv' | 'ndjson', filters: AuditFilters): Promise<string> {
    return (await this.api.getText(authPath('/admin/audit/export') + toQueryString({ format, ...filters }))).body;
  }

  async accessAt(userId: string, at: string): Promise<AccessAtView> {
    return (await this.api.get<AccessAtView>(authPath('/admin/audit/access') + toQueryString({ userId, at }))).body as AccessAtView;
  }

  private async page(url: string, page: number, size: number): Promise<AuditPage> {
    const body = (await this.api.get<any>(url)).body ?? {};
    return {
      items: Array.isArray(body.items) ? body.items : [],
      page: body.page ?? page,
      size: body.size ?? size,
      total: body.total ?? 0,
      totalPages: body.totalPages ?? 0
    };
  }
}
