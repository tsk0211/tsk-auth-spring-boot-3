import { Injectable, inject } from '@angular/core';
import { ApiService } from '../api.service';
import { authPath } from './auth-paths';

/** A social sign-in the server offers. `type` is "oidc" or "oauth2". */
export interface ExternalProviderView {
  id: string;
  name: string;
  type: string;
  loginPath: string;
  signupPath: string;
}

/** `GET /v1/auth/providers`: what the sign-in and sign-up pages can offer. */
export interface ProvidersInfo {
  password: boolean;
  providers: ExternalProviderView[];
  factorTypes: string[];
}

const NONE: ProvidersInfo = { password: true, providers: [], factorTypes: [] };

/** Reads the public providers list; answers an empty list when the call fails, since the pages work without it. */
@Injectable({ providedIn: 'root' })
export class ProvidersApi {
  private api = inject(ApiService);

  async load(): Promise<ProvidersInfo> {
    try {
      const body = (await this.api.get<any>(authPath('/providers'))).body ?? {};
      return {
        password: body.password !== false,
        providers: Array.isArray(body.providers) ? body.providers.map((p: ExternalProviderView) => this.onGateway(p)) : [],
        factorTypes: Array.isArray(body.factorTypes) ? body.factorTypes : []
      };
    } catch {
      return NONE;
    }
  }

  /** The sign-in links are gateway paths: a browser navigation, so they need the API base when it is on another host. */
  private onGateway(p: ExternalProviderView): ExternalProviderView {
    return {
      ...p,
      loginPath: p.loginPath ? this.api.resolveUrl(p.loginPath) : p.loginPath,
      signupPath: p.signupPath ? this.api.resolveUrl(p.signupPath) : p.signupPath
    };
  }
}
