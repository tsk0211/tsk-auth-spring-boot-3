import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { authPath, seg } from '../../core/api/auth-paths';

/** `POST /admin/clients` answers 201 with the secret, shown this once. */
export interface ClientCreated {
  clientId: string;
  clientSecret: string;
  name: string;
  scopes: string[];
  message?: string;
}

/** RFC 6749 token answer. */
export interface ClientToken {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope?: string;
}

/** OAuth2 client-credentials clients (auth-provider-m2m): admin create/deactivate and the unversioned token endpoint. */
@Injectable({ providedIn: 'root' })
export class OAuthClientsApi {
  private api = inject(ApiService);

  /** Needs system:config. */
  async create(name: string, scopes: string[]): Promise<ClientCreated> {
    return (await this.api.post<ClientCreated>(authPath('/admin/clients'), { name, scopes })).body as ClientCreated;
  }

  /** 404 CLIENT_NOT_FOUND. */
  async deactivate(clientId: string): Promise<void> {
    await this.api.delete(authPath(`/admin/clients/${seg(clientId)}`));
  }

  /**
   * `POST /oauth/token`, form-encoded, outside the /v1/auth base. 400 invalid_scope; 401 for a wrong client or
   * secret. Sent without cookies: a machine client has none.
   */
  async token(clientId: string, clientSecret: string, scope?: string): Promise<ClientToken> {
    const res = await this.api.postForm<ClientToken>('/oauth/token', {
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
      scope
    }, { withCredentials: false });
    return res.body as ClientToken;
  }
}
