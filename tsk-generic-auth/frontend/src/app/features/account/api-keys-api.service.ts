import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { AuthStore } from '../../core/auth.store';
import { authPath, seg } from '../../core/api/auth-paths';

/** One key as `GET /accounts/{id}/apikeys` lists it. The raw key is never listed. */
export interface ApiKeyView {
  id: string;
  name: string;
  displayPrefix: string;
  scopes: string[];
  expiresAt?: string | null;
  lastUsedAt?: string | null;
  createdAt?: string;
  revoked: boolean;
}

/** The create answer: the key's view plus `key`, the raw key, shown this once. */
export interface ApiKeyCreated extends ApiKeyView {
  key: string;
  message?: string;
}

/**
 * The signed-in user's API keys (auth-provider-m2m): `/accounts/{id}/apikeys`. A request made with an API key
 * cannot manage keys. 400 SCOPE_NOT_ALLOWED when a scope exceeds the owner's permissions; 409 at the per-user limit.
 */
@Injectable({ providedIn: 'root' })
export class ApiKeysApi {
  private api = inject(ApiService);
  private store = inject(AuthStore);

  async list(): Promise<ApiKeyView[]> {
    const res = await this.api.get<any>(this.path());
    return Array.isArray(res.body?.keys) ? res.body.keys : [];
  }

  /** `scopes` is required; `["*"]` means full access. `validityDays` is 1–3650. */
  async create(name: string, scopes: string[], validityDays?: number): Promise<ApiKeyCreated> {
    const body: { name: string; scopes: string[]; validityDays?: number } = { name, scopes };
    if (validityDays) body.validityDays = validityDays;
    return (await this.api.post<ApiKeyCreated>(this.path(), body)).body as ApiKeyCreated;
  }

  /** 404 for a missing key and for another user's key alike. */
  async revoke(keyId: string): Promise<void> {
    await this.api.delete(this.path(`/${seg(keyId)}`));
  }

  private path(suffix = ''): string {
    return authPath(`/accounts/${seg(this.store.user()?.userId ?? '')}/apikeys${suffix}`);
  }
}
