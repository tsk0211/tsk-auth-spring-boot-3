import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { AuthStore } from '../../core/auth.store';
import { authPath, seg } from '../../core/api/auth-paths';

/** One factor as `GET /accounts/{id}/factors` describes it. */
export interface FactorView {
  id: string;
  type: string;
  status: string;
  label?: string;
  createdAt?: string;
  lastUsedAt?: string;
}

/** `POST /accounts/{id}/factors` answers with the pending factor and what the person needs to finish setting it up. */
export interface EnrollmentStart {
  factor: FactorView;
  setup: Record<string, any>;
}

/** The library sends the step-up code (a current factor code or a backup code) in this header. */
export const STEP_UP_HEADER = 'X-Step-Up-Code';

/**
 * The signed-in user's second factors and backup codes: `/accounts/{id}/factors` and `/accounts/{id}/backupcodes`.
 * Keeps the last list read, so every card on the page sees the same factors.
 */
@Injectable({ providedIn: 'root' })
export class FactorsApi {
  private api = inject(ApiService);
  private store = inject(AuthStore);

  readonly factors = signal<FactorView[]>([]);
  /** Once a factor is active, adding another needs a step-up code (the library's rule). */
  readonly hasActiveFactor = computed(() => this.factors().some(f => f.status === 'ACTIVE'));

  userId(): string {
    return this.store.user()?.userId ?? '';
  }

  async refresh(): Promise<FactorView[]> {
    const res = await this.api.get<any>(this.base('/factors'));
    const list: FactorView[] = res.body?.factors ?? [];
    this.factors.set(list);
    return list;
  }

  /** Starts an enrollment; the body names the type (TOTP, SMS, EMAIL, WEBAUTHN), a label and an address or phone. */
  async enroll(body: { type: string; label?: string; address?: string; phone?: string }, stepUpCode?: string): Promise<EnrollmentStart> {
    const res = await this.api.post<EnrollmentStart>(this.base('/factors'), body, this.stepUp(stepUpCode));
    return res.body as EnrollmentStart;
  }

  /** Confirms an enrollment with a code, or a WebAuthn credential as JSON text. The first factor returns backup codes. */
  async confirm(factorId: string, proof: string): Promise<{ factor: FactorView; backupCodes?: string[] }> {
    return (await this.api.patch<any>(this.base(`/factors/${seg(factorId)}`), { proof })).body;
  }

  /** Sends a fresh SMS or email code for an active factor, to use as a step-up code. */
  async challenge(factorId: string): Promise<void> {
    await this.api.post(this.base(`/factors/${seg(factorId)}/challenges`), {});
  }

  /** Removing an active factor needs a step-up code; a pending one is just cancelled. */
  async remove(factorId: string, stepUpCode?: string): Promise<void> {
    await this.api.delete(this.base(`/factors/${seg(factorId)}`), this.stepUp(stepUpCode));
  }

  async backupCodes(stepUpCode: string): Promise<string[]> {
    const res = await this.api.get<any>(this.base('/backupcodes'), this.stepUp(stepUpCode));
    return res.body?.codes ?? [];
  }

  async regenerateBackupCodes(stepUpCode: string): Promise<string[]> {
    const res = await this.api.post<any>(this.base('/backupcodes'), {}, this.stepUp(stepUpCode));
    return res.body?.codes ?? [];
  }

  private stepUp(code?: string): { headers?: Record<string, string> } {
    return code ? { headers: { [STEP_UP_HEADER]: code } } : {};
  }

  private base(suffix: string): string {
    return authPath(`/accounts/${seg(this.userId())}${suffix}`);
  }
}
