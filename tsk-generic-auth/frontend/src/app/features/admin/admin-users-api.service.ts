import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { authPath, seg } from '../../core/api/auth-paths';
import { toQueryString } from '../../core/api/query-string';

/** One of a user's global relationships (role grants), as the admin list shows them. */
export interface RelationshipView {
  id: string;
  role: string;
  effect: string;
  resourceType?: string;
  resourceId?: string;
}

export interface AdminUserView {
  id: string;
  email: string;
  username?: string | null;
  name?: string | null;
  providers?: string[];
  status: string;
  relationships: RelationshipView[];
  effectivePermissions: string[];
  createdAt?: string;
  lastLoginAt?: string | null;
}

export interface UserPage {
  items: AdminUserView[];
  page: number;
  size: number;
  total: number;
  totalPages: number;
}

/** What `POST /admin/users/{id}/relationships` takes: a role, optionally on one resource; `deny` restricts instead. */
export interface RelationshipGrant {
  role: string;
  resourceType?: string;
  resourceId?: string;
  deny: boolean;
}

/** User and role administration, `/v1/auth/admin/...` (needs identity:user-read, and more for changes). */
@Injectable({ providedIn: 'root' })
export class AdminUsersApi {
  private api = inject(ApiService);

  /** `{roles, permissions}`: the assignable roles (OWNER left out) and every known permission. */
  async metadata(): Promise<{ roles: string[]; permissions: string[] }> {
    const body = (await this.api.get<any>(authPath('/admin/metadata'))).body ?? {};
    return { roles: body.roles ?? [], permissions: body.permissions ?? [] };
  }

  /** Name like `^[A-Z][A-Z0-9_]{1,49}$`; you can only bundle permissions you hold. */
  async createRole(name: string, permissions: string[]): Promise<void> {
    await this.api.post(authPath('/admin/roles'), { name, permissions });
  }

  async users(page: number, size: number, q?: string): Promise<UserPage> {
    const body = (await this.api.get<any>(authPath('/admin/users') + toQueryString({ page, size, q }))).body ?? {};
    return {
      items: Array.isArray(body.items) ? body.items : [],
      page: body.page ?? page,
      size: body.size ?? size,
      total: body.total ?? 0,
      totalPages: body.totalPages ?? 0
    };
  }

  /** ACTIVE or SUSPENDED; ACTIVE also unlocks an account that failed sign-ins locked. */
  async setStatus(userId: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<void> {
    await this.api.put(authPath(`/admin/users/${seg(userId)}/status`), { status });
  }

  async deleteUser(userId: string): Promise<void> {
    await this.api.delete(authPath(`/admin/users/${seg(userId)}`));
  }

  async grant(userId: string, grant: RelationshipGrant): Promise<RelationshipView> {
    const body: Record<string, unknown> = { role: grant.role, deny: grant.deny };
    if (grant.resourceType) body['resourceType'] = grant.resourceType;
    if (grant.resourceId) body['resourceId'] = grant.resourceId;
    return (await this.api.post<any>(authPath(`/admin/users/${seg(userId)}/relationships`), body)).body;
  }

  async revoke(userId: string, relationshipId: string): Promise<void> {
    await this.api.delete(authPath(`/admin/users/${seg(userId)}/relationships/${seg(relationshipId)}`));
  }

  /** Creates a new ACTIVE key of the type; the old one keeps validating for one token lifetime. 201. */
  async rotateKey(type: 'ACCESS' | 'REFRESH' | 'COOKIE'): Promise<Record<string, unknown>> {
    return (await this.api.post<any>(authPath('/admin/signingkeys'), { type })).body ?? {};
  }

  /** The public keys, unversioned at `/.well-known/jwks.json`. */
  async jwks(): Promise<unknown> {
    return (await this.api.get<any>('/.well-known/jwks.json')).body;
  }
}
