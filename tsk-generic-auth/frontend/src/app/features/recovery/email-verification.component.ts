import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { RecoveryApi } from './recovery-api.service';

/** R2: email verification, by the emailed link's token or by the code (which works in the browser that asked). */
@Component({
  selector: 'app-email-verification',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header"><strong>R2 — Email verification</strong></div>
      <div class="card-body">
        @if (!showConfirm()) {
          <p class="endpoint-note">POST /v1/auth/verifications</p>
          <form (ngSubmit)="request()">
            <div class="form-group">
              <label>Email to verify</label>
              <input type="email" [(ngModel)]="email" name="vemail" class="form-control" />
            </div>
            <div class="inline-row">
              <button type="submit" class="btn btn-primary" [disabled]="busy()">Send verification email</button>
              <button type="button" class="btn btn-secondary" (click)="showConfirm.set(true)">I have a link or code</button>
            </div>
          </form>
        } @else {
          <p class="endpoint-note">POST /v1/auth/verifications/confirmations — send the token, or the email with the code</p>
          <form (ngSubmit)="confirm()">
            <div class="form-group">
              <label>Verification token (from the link)</label>
              <input type="text" [(ngModel)]="token" name="vtoken" class="form-control" placeholder="Paste token here" />
            </div>
            <div class="form-group">
              <label>Email</label>
              <input type="email" [(ngModel)]="email" name="vemail2" class="form-control" />
            </div>
            <div class="form-group">
              <label>Code (instead of the token)</label>
              <input type="text" [(ngModel)]="code" name="vcode" class="form-control" maxlength="24" autocomplete="one-time-code" />
            </div>
            <div class="inline-row">
              <button type="submit" class="btn btn-primary" [disabled]="busy()">Confirm verification</button>
              <button type="button" class="btn btn-secondary" (click)="showConfirm.set(false)">Back</button>
            </div>
          </form>
        }
      </div>
    </div>
  `
})
export class EmailVerificationComponent implements OnInit {
  private recovery = inject(RecoveryApi);
  private notify = inject(NotifyService);

  readonly initialToken = input<string>('');
  readonly busy = signal(false);
  readonly showConfirm = signal(false);
  email = '';
  token = '';
  code = '';

  ngOnInit() {
    if (this.initialToken()) {
      this.token = this.initialToken();
      this.showConfirm.set(true);
    }
  }

  async request() {
    if (!this.email) return;
    this.busy.set(true);
    try {
      await this.recovery.requestVerification(this.email);
      this.notify.toast('Verification email sent (or in server log if mail not configured).', 'info');
      this.showConfirm.set(true);
    } catch (err: any) {
      if (err?.status === 503) {
        this.notify.toast('503 — No mail sender configured.', 'warning');
        this.showConfirm.set(true);
      } else {
        this.notify.showApiError(err, 'Verification request failed');
      }
    } finally {
      this.busy.set(false);
    }
  }

  async confirm() {
    const body: { token?: string; email?: string; code?: string } = {};
    if (this.token.trim()) body.token = this.token.trim();
    if (this.email.trim()) body.email = this.email.trim();
    if (this.code.trim()) body.code = this.code.trim();
    if (!body.token && !body.code) return;
    this.busy.set(true);
    try {
      await this.recovery.confirmVerification(body);
      this.notify.toast('Email verified!', 'success');
      this.showConfirm.set(false);
      this.token = '';
      this.code = '';
    } catch (err: any) {
      this.notify.showApiError(err, 'Verification failed');
    } finally {
      this.busy.set(false);
    }
  }
}
