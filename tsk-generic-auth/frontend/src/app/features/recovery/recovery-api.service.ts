import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { authPath } from '../../core/api/auth-paths';

/** The public "I cannot sign in" routes: `/recoveries`, `/verifications` and `/account-unlocks`. */
@Injectable({ providedIn: 'root' })
export class RecoveryApi {
  private api = inject(ApiService);

  /** Always the same answer, whether or not the account exists. 503 without a mail sender. */
  async requestReset(email: string): Promise<void> {
    await this.api.post(authPath('/recoveries'), { email });
  }

  /** Whether a reset link still works: 200 `{valid, expiresAt}`, 400 invalid or used, 410 expired. */
  async validateReset(token: string): Promise<{ valid: boolean; expiresAt?: string }> {
    return (await this.api.post<any>(authPath('/recoveries/validations'), { token })).body ?? { valid: false };
  }

  /** Sets the new password (checked against the password policy) and ends every session. */
  async confirmReset(token: string, newPassword: string): Promise<void> {
    await this.api.post(authPath('/recoveries/confirmations'), { token, newPassword });
  }

  async requestVerification(email: string): Promise<void> {
    await this.api.post(authPath('/verifications'), { email });
  }

  /** A link token, or an email with the code (the code works only in the browser that asked for it). */
  async confirmVerification(body: { token?: string; email?: string; code?: string }): Promise<void> {
    await this.api.post(authPath('/verifications/confirmations'), body);
  }

  /** 202, always the same reply; a locked account gets a 6-digit code by email. */
  async requestUnlock(email: string): Promise<void> {
    await this.api.post(authPath('/account-unlocks'), { email });
  }

  /** 200 unlocked; 400 wrong, used or expired code. */
  async confirmUnlock(email: string, code: string): Promise<void> {
    await this.api.post(authPath('/account-unlocks/confirmations'), { email, code });
  }
}
