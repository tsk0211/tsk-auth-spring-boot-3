import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { RecoveryApi } from './recovery-api.service';

/**
 * U1: unlocking an account that too many failed sign-ins locked. The code is emailed when the account locks, and
 * again on request. Both routes are public; the request always gets the same 202.
 */
@Component({
  selector: 'app-account-unlock',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header"><strong>U1 — Unlock a locked account</strong></div>
      <div class="card-body">
        <p class="endpoint-note">POST /v1/auth/account-unlocks · POST /v1/auth/account-unlocks/confirmations</p>
        <p class="hint-text">An administrator can also unlock it by setting the status to ACTIVE (D3, admin page).</p>
        <form (ngSubmit)="confirm()">
          <div class="form-group">
            <label>Email</label>
            <input type="email" [(ngModel)]="email" name="uemail" class="form-control" placeholder="you@example.com" />
          </div>
          <div class="inline-row">
            <button type="button" class="btn btn-secondary" (click)="request()" [disabled]="busy() || !email">Email me a code</button>
          </div>
          <div class="form-group code-row">
            <label>6-digit code</label>
            <input type="text" [(ngModel)]="code" name="ucode" class="form-control" maxlength="6" inputmode="numeric"
              pattern="\\d{6}" autocomplete="one-time-code" />
          </div>
          <button type="submit" class="btn btn-primary" [disabled]="busy() || !email || !code">Unlock account</button>
        </form>
      </div>
    </div>
  `,
  styles: [`.code-row { margin-top: 0.75rem; }`]
})
export class AccountUnlockComponent {
  private recovery = inject(RecoveryApi);
  private notify = inject(NotifyService);

  readonly busy = signal(false);
  email = '';
  code = '';

  async request() {
    if (!this.email) return;
    this.busy.set(true);
    try {
      await this.recovery.requestUnlock(this.email);
      this.notify.toast('If this account is locked, an unlock code was emailed (see the server log without mail).', 'info');
    } catch (err: any) {
      this.notify.showApiError(err, 'Unlock request failed');
    } finally {
      this.busy.set(false);
    }
  }

  async confirm() {
    if (!this.email || !this.code) return;
    this.busy.set(true);
    try {
      await this.recovery.confirmUnlock(this.email, this.code.trim());
      this.notify.toast('Account unlocked. You can sign in again.', 'success');
      this.code = '';
    } catch (err: any) {
      this.notify.showApiError(err, 'Unlock failed');
    } finally {
      this.busy.set(false);
    }
  }
}
