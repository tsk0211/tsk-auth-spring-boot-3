import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PasswordResetComponent } from './password-reset.component';
import { EmailVerificationComponent } from './email-verification.component';
import { AccountUnlockComponent } from './account-unlock.component';

/** Which card a link opened the page for. */
type RecoveryMode = 'reset' | 'verify' | 'unlock' | '';

/**
 * Recovery and verification. The emailed links open `/auth/reset-password?token=` and `/auth/verify-email?token=`,
 * which route here with `data.mode`; `/recovery?mode=unlock` opens the unlock card first.
 */
@Component({
  selector: 'app-recovery',
  standalone: true,
  imports: [PasswordResetComponent, EmailVerificationComponent, AccountUnlockComponent],
  template: `
<div class="page-container">
  <h2>Recovery &amp; verification</h2>

  <div class="card">
    <div class="card-header"><strong>R3 — Library behavior notes</strong></div>
    <div class="card-body notes">
      <ul>
        <li>The reply to a recovery, verification or unlock request is <strong>always the same</strong> whether or not the email exists — no account enumeration.</li>
        <li>A successful password reset <strong>ends all existing sessions</strong>, and unlocks a locked account.</li>
        <li>New passwords are checked against the password policy; a 400 lists each rule that failed.</li>
        <li><strong>503</strong> means no mail sender is configured. Install and configure <code>auth-mailer</code>.</li>
        <li>Tokens and codes are single-use.</li>
      </ul>
    </div>
  </div>

  @if (mode() === 'unlock') {
    <app-account-unlock />
  }
  <app-password-reset [initialToken]="resetToken()" />
  <app-email-verification [initialToken]="verifyToken()" />
  @if (mode() !== 'unlock') {
    <app-account-unlock />
  }
</div>
  `,
  styles: [`
    .notes { font-size: 0.875rem; }
    .notes ul { margin: 0; padding-left: 1.25rem; line-height: 1.8; }
  `]
})
export class RecoveryComponent implements OnInit {
  private route = inject(ActivatedRoute);

  readonly mode = signal<RecoveryMode>('');
  readonly resetToken = signal('');
  readonly verifyToken = signal('');

  ngOnInit() {
    // The token is used once by the card it belongs to; it is not logged or kept anywhere else.
    const query = this.route.snapshot.queryParamMap;
    const token = query.get('token') ?? '';
    const mode = String(this.route.snapshot.data?.['mode'] ?? query.get('mode') ?? query.get('type') ?? '');
    if (mode === 'reset' || mode === 'verify' || mode === 'unlock') this.mode.set(mode);
    if (token && this.mode() === 'reset') this.resetToken.set(token);
    if (token && this.mode() === 'verify') this.verifyToken.set(token);
  }
}
