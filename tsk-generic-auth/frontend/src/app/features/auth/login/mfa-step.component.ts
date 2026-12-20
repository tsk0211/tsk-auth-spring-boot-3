import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PasskeyCeremony } from '../../../core/webauthn/passkey-ceremony';
import { LoginApi } from './login-api.service';
import { LoginStep, MfaLogin, isSentCodeFactor, isWebAuthnFactor } from './login-step';

/**
 * The second step of a login: answers the factor the server already challenged, switches to another factor
 * (`POST /sessions/{id}/challenges`), or takes a backup code (sent with no type or factor, so every factor and the
 * backup codes are tried).
 */
@Component({
  selector: 'app-mfa-step',
  standalone: true,
  imports: [FormsModule],
  template: `
    <p class="hint-text">Second factor: <strong>{{ current().mfaType }}</strong> — POST /v1/auth/sessions/{{ current().loginId }}/factors</p>
    @if (webauthn()) {
      <p>Use your security key or passkey to finish signing in.</p>
      <button type="button" class="btn btn-primary wide" (click)="answerWithPasskey()" [disabled]="busy()">Use security key</button>
    } @else {
      @if (useBackupCode()) {
        <p>Enter one of your backup codes. Each code works once.</p>
      } @else if (sentCode()) {
        <p>A code was sent. Check the server log if mail or SMS is not configured.</p>
      } @else {
        <p>Open your authenticator app and enter the 6-digit code.</p>
      }
      <form (ngSubmit)="answerWithCode()">
        <div class="form-group">
          <label>{{ useBackupCode() ? 'Backup code' : 'Code' }}</label>
          <input type="text" [(ngModel)]="code" name="code" required class="form-control"
            maxlength="32" autocomplete="one-time-code" autofocus />
        </div>
        <button type="submit" class="btn btn-primary wide" [disabled]="busy()">Verify</button>
      </form>
    }
    @if (error()) { <div class="alert alert-error">{{ error() }}</div> }

    <div class="alternatives">
      @for (f of otherFactors(); track f.id) {
        <button type="button" class="btn btn-secondary btn-sm" (click)="switchTo(f.id)" [disabled]="busy()">
          Use {{ f.type }}{{ f.label ? ' — ' + f.label : '' }}
        </button>
      }
      <button type="button" class="btn btn-secondary btn-sm" (click)="toggleBackupCode()" [disabled]="busy()">
        {{ useBackupCode() ? 'Use my factor instead' : 'Use a backup code' }}
      </button>
    </div>
  `,
  styles: [`
    .wide { width: 100%; }
    .alternatives { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 1rem; }
  `]
})
export class MfaStepComponent {
  private loginApi = inject(LoginApi);
  private ceremony = inject(PasskeyCeremony);

  readonly step = input.required<MfaLogin>();
  /** Any later step (tokens, or a pending link) goes back to the page. */
  readonly advanced = output<LoginStep>();

  /** The step after a switch to another factor; falls back to the input. */
  private readonly switched = signal<MfaLogin | null>(null);
  readonly current = computed(() => {
    const s = this.switched();
    return s && s.loginId === this.step().loginId ? s : this.step();
  });
  readonly busy = signal(false);
  readonly error = signal('');
  readonly useBackupCode = signal(false);
  readonly webauthn = computed(() => !this.useBackupCode() && isWebAuthnFactor(this.current().mfaType));
  readonly sentCode = computed(() => isSentCodeFactor(this.current().mfaType));
  readonly otherFactors = computed(() => this.current().factors.filter(f => f.id !== this.current().factorId));
  code = '';

  toggleBackupCode() {
    this.useBackupCode.update(v => !v);
    this.error.set('');
  }

  async switchTo(factorId: string) {
    await this.run(async () => {
      const next = await this.loginApi.challenge(this.current().loginId, factorId);
      if (next.kind === 'mfa') {
        // The challenge answer may leave out the factor list; keep the one we have.
        this.switched.set({ ...next, factors: next.factors.length ? next.factors : this.current().factors });
        this.useBackupCode.set(false);
        this.code = '';
      } else {
        this.advanced.emit(next);
      }
    });
  }

  async answerWithCode() {
    const value = this.code.trim();
    if (!value) return;
    const s = this.current();
    const answer = this.useBackupCode() ? { value } : { value, type: s.mfaType, factorId: s.factorId };
    await this.run(async () => this.advanced.emit(await this.loginApi.submit(s.loginId, answer)));
  }

  async answerWithPasskey() {
    const s = this.current();
    await this.run(async () => {
      const assertion = await this.ceremony.getAssertion(s.challenge);
      const next = await this.loginApi.submit(s.loginId, { type: s.mfaType, factorId: s.factorId, value: JSON.stringify(assertion) });
      this.advanced.emit(next);
    });
  }

  private async run(action: () => Promise<void>) {
    this.error.set('');
    this.busy.set(true);
    try {
      await action();
    } catch (err: any) {
      this.error.set(err?.status === 410
        ? 'This sign-in expired. Start again.'
        : err?.error?.message || err?.message || 'Verification failed.');
    } finally {
      this.busy.set(false);
    }
  }
}
