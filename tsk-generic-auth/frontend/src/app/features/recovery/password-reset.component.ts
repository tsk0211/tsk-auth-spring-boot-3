import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { PasswordViolationsComponent } from '../../shared/password-policy/password-violations.component';
import { RecoveryApi } from './recovery-api.service';

type LinkState = 'unchecked' | 'checking' | 'valid' | 'invalid' | 'expired' | 'unsupported';

/** R1: forgot password. Requests the link, checks it (`/recoveries/validations`), then sets the new password. */
@Component({
  selector: 'app-password-reset',
  standalone: true,
  imports: [FormsModule, PasswordViolationsComponent],
  template: `
    <div class="card">
      <div class="card-header"><strong>R1 — Forgot password</strong></div>
      <div class="card-body">
        @if (!showTokenForm()) {
          <p class="endpoint-note">POST /v1/auth/recoveries</p>
          <form (ngSubmit)="request()">
            <div class="form-group">
              <label>Your email</label>
              <input type="email" [(ngModel)]="email" name="email" class="form-control" placeholder="you@example.com" />
            </div>
            <div class="inline-row">
              <button type="submit" class="btn btn-primary" [disabled]="busy()">Request password reset</button>
              <button type="button" class="btn btn-secondary" (click)="showTokenForm.set(true)">I have a link</button>
            </div>
          </form>
        } @else {
          <p class="hint-text">
            The emailed link opens /auth/reset-password?token=… (or see the server log if mail is not configured).
          </p>
          <form (ngSubmit)="confirm()">
            <div class="form-group">
              <label>Token (from the email link)</label>
              <div class="inline-row">
                <input type="text" [(ngModel)]="token" name="token" class="form-control grow" placeholder="Paste token here"
                  (ngModelChange)="linkState.set('unchecked')" />
                <button type="button" class="btn btn-secondary" (click)="validate()" [disabled]="busy() || !token">Check link</button>
              </div>
              <small class="link-state" [class.ok]="linkState() === 'valid'" [class.bad]="linkState() === 'invalid' || linkState() === 'expired'">
                {{ linkText() }}
              </small>
            </div>
            <div class="form-group">
              <label>New password</label>
              <input type="password" [(ngModel)]="newPassword" name="pw" class="form-control" autocomplete="new-password" />
            </div>
            <app-password-violations [error]="lastError()" />
            <div class="inline-row">
              <button type="submit" class="btn btn-primary" [disabled]="busy()">Reset password</button>
              <button type="button" class="btn btn-secondary" (click)="back()">Back</button>
            </div>
          </form>
        }
      </div>
    </div>
  `,
  styles: [`
    .grow { flex: 1; min-width: 12rem; }
    .link-state { display: block; margin-top: 0.25rem; color: var(--text-muted); }
    .link-state.ok { color: var(--success); }
    .link-state.bad { color: var(--danger); }
  `]
})
export class PasswordResetComponent implements OnInit {
  private recovery = inject(RecoveryApi);
  private notify = inject(NotifyService);

  /** A token from the link the person opened; it is checked straight away. */
  readonly initialToken = input<string>('');

  readonly busy = signal(false);
  readonly showTokenForm = signal(false);
  readonly linkState = signal<LinkState>('unchecked');
  readonly expiresAt = signal('');
  readonly lastError = signal<unknown>(null);
  email = '';
  token = '';
  newPassword = '';

  ngOnInit() {
    if (this.initialToken()) {
      this.token = this.initialToken();
      this.showTokenForm.set(true);
      void this.validate();
    }
  }

  linkText(): string {
    switch (this.linkState()) {
      case 'checking': return 'Checking…';
      case 'valid': return `Link works${this.expiresAt() ? ' until ' + this.expiresAt() : ''}. POST /v1/auth/recoveries/validations`;
      case 'invalid': return 'Invalid or already used. Request a new link.';
      case 'expired': return 'This link expired. Request a new one.';
      case 'unsupported': return 'This server does not offer link checks (404); you can still try the reset.';
      default: return '';
    }
  }

  back() {
    this.showTokenForm.set(false);
    this.token = '';
    this.linkState.set('unchecked');
    this.lastError.set(null);
  }

  async request() {
    if (!this.email) return;
    this.busy.set(true);
    try {
      await this.recovery.requestReset(this.email);
      this.notify.toast('If an account exists, a reset email was sent.', 'info');
      this.showTokenForm.set(true);
    } catch (err: any) {
      if (err?.status === 503) {
        this.notify.toast('503 — No mail sender configured. The token may appear in the server log.', 'warning');
        this.showTokenForm.set(true);
      } else {
        this.notify.showApiError(err, 'Recovery request failed');
      }
    } finally {
      this.busy.set(false);
    }
  }

  async validate() {
    if (!this.token) return;
    this.linkState.set('checking');
    try {
      const res = await this.recovery.validateReset(this.token.trim());
      this.expiresAt.set(res.expiresAt ?? '');
      this.linkState.set(res.valid ? 'valid' : 'invalid');
    } catch (err: any) {
      this.linkState.set(err?.status === 410 ? 'expired' : err?.status === 404 ? 'unsupported' : 'invalid');
    }
  }

  async confirm() {
    if (!this.token || !this.newPassword) return;
    this.lastError.set(null);
    this.busy.set(true);
    try {
      await this.recovery.confirmReset(this.token.trim(), this.newPassword);
      this.notify.toast('Password reset! All sessions ended. Please sign in again.', 'success');
      this.back();
      this.newPassword = '';
    } catch (err: any) {
      this.lastError.set(err);
      this.notify.showApiError(err, 'Password reset failed');
    } finally {
      this.busy.set(false);
    }
  }
}
