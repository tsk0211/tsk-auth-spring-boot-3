import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { AuthStore } from '../../core/auth.store';
import { authPath, seg } from '../../core/api/auth-paths';
import { toQueryString } from '../../core/api/query-string';

/** `GET /accounts/{id}/credentials`: which sign-in methods the account has. */
export interface CredentialSummary {
  providers: string[];
  hasPassword: boolean;
  hasPin: boolean;
  hasMfa: boolean;
}

/** One line of `GET /accounts/{id}/activity` (auth-audit). */
export interface ActivityItem {
  at: string;
  action: string;
  outcome: string;
  doneBy: string;
  ipAddress?: string;
  device?: string;
}

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
  totalPages: number;
}

/** The signed-in user's own account, `/v1/auth/accounts/{id}`; the id is always the caller's. */
@Injectable({ providedIn: 'root' })
export class AccountApi {
  private api = inject(ApiService);
  private store = inject(AuthStore);

  userId(): string {
    return this.store.user()?.userId ?? '';
  }

  async profile(): Promise<Record<string, unknown>> {
    return (await this.api.get<any>(this.path())).body ?? {};
  }

  /** Only the fields sent change; null clears one. */
  async updateProfile(patch: Record<string, unknown>): Promise<void> {
    await this.api.patch(this.path(), patch);
  }

  /** 400 with `violations` when the new password breaks the password policy. */
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await this.api.put(this.path('/password'), { currentPassword, newPassword });
  }

  /** `currentPin` is needed only when a PIN is already set. */
  async changePin(newPin: string, currentPin?: string): Promise<void> {
    const body: { newPin: string; currentPin?: string } = { newPin };
    if (currentPin) body.currentPin = currentPin;
    await this.api.put(this.path('/pin'), body);
  }

  async credentials(): Promise<CredentialSummary> {
    return (await this.api.get<CredentialSummary>(this.path('/credentials'))).body as CredentialSummary;
  }

  /** First password (and optional PIN) for an account that has none, such as a social sign-in. */
  async setUpCredentials(password: string, pin?: string): Promise<void> {
    const body: { password: string; pin?: string } = { password };
    if (pin) body.pin = pin;
    await this.api.post(this.path('/credentials'), body);
  }

  /** Without `confirm` the answer is only the warning; with it and the password, the email changes and the person is signed out. */
  async changeEmail(newEmail: string, password?: string, confirm = false): Promise<Record<string, unknown>> {
    const body: { newEmail: string; password?: string; confirm?: boolean } = { newEmail };
    if (confirm) {
      body.confirm = true;
      body.password = password;
    }
    return (await this.api.put<any>(this.path('/email'), body)).body ?? {};
  }

  /** Needs the password, or a step-up code in `X-Step-Up-Code` for an account without one. */
  async deleteAccount(password?: string, stepUpCode?: string): Promise<void> {
    await this.api.delete(this.path(), {
      body: password ? { password } : undefined,
      headers: stepUpCode ? { 'X-Step-Up-Code': stepUpCode } : undefined
    });
  }

  async activity(page: number, size: number, from?: string, to?: string): Promise<Page<ActivityItem>> {
    const res = await this.api.get<any>(this.path('/activity') + toQueryString({ page, size, from, to }));
    const body = res.body ?? {};
    return {
      items: Array.isArray(body.items) ? body.items : [],
      page: body.page ?? page,
      size: body.size ?? size,
      total: body.total ?? 0,
      totalPages: body.totalPages ?? 0
    };
  }

  private path(suffix = ''): string {
    return authPath(`/accounts/${seg(this.userId())}${suffix}`);
  }
}
