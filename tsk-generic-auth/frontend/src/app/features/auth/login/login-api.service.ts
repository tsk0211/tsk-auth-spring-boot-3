import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../../core/api.service';
import { authPath, seg } from '../../../core/api/auth-paths';
import { LoginStep, readLoginStep } from './login-step';

/** What `POST /sessions/{loginId}/factors` takes. */
export interface FactorAnswer {
  type?: string;
  value: string;
  factorId?: string;
  rememberMe?: boolean;
}

/** The library's login API, `/v1/auth/sessions`: start, answer factors, challenge another factor, poll. */
@Injectable({ providedIn: 'root' })
export class LoginApi {
  private api = inject(ApiService);

  /** `POST /sessions`: names the account and the first factor type ("PASSWORD", "PIN", ...). */
  async start(identifier: string, method?: string): Promise<LoginStep> {
    const body: { identifier: string; method?: string } = { identifier };
    if (method) body.method = method;
    return readLoginStep((await this.api.post<any>(authPath('/sessions'), body)).body);
  }

  /** `POST /sessions/passkeys`: a login with no identifier; the answer carries the browser challenge. 404 when off. */
  async startPasskey(): Promise<LoginStep> {
    return readLoginStep((await this.api.post<any>(authPath('/sessions/passkeys'), {})).body);
  }

  async submit(loginId: string, answer: FactorAnswer): Promise<LoginStep> {
    const res = await this.api.post<any>(authPath(`/sessions/${seg(loginId)}/factors`), answer);
    return readLoginStep(res.body, loginId);
  }

  /** `POST /sessions/{loginId}/challenges`: switches the second step to another factor and sends its code. */
  async challenge(loginId: string, factorId: string): Promise<LoginStep> {
    const res = await this.api.post<any>(authPath(`/sessions/${seg(loginId)}/challenges`), { factorId });
    return readLoginStep(res.body, loginId);
  }

  /** `GET /sessions/{loginId}`: 410 once the login expired or finished. */
  async status(loginId: string): Promise<LoginStep> {
    return readLoginStep((await this.api.get<any>(authPath(`/sessions/${seg(loginId)}`))).body, loginId);
  }
}
