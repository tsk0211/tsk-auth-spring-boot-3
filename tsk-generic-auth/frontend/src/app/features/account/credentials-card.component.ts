import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { PasswordViolationsComponent } from '../../shared/password-policy/password-violations.component';
import { AccountApi, CredentialSummary } from './account-api.service';

/** C3: sign-in methods, password change (checked by the password policy), PIN, and a first password for social accounts. */
@Component({
  selector: 'app-credentials-card',
  standalone: true,
  imports: [FormsModule, PasswordViolationsComponent],
  template: `
    <div class="card">
      <div class="card-header">
        <strong>C3 — Credentials</strong>
        <button class="btn btn-secondary btn-sm" (click)="load()" [disabled]="busy()">↺ Reload</button>
      </div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/accounts/{{ accountApi.userId() }}/credentials</p>
        @if (summary(); as s) {
          <p class="hint-text">
            Password: <strong>{{ s.hasPassword ? 'set' : 'not set' }}</strong> ·
            PIN: <strong>{{ s.hasPin ? 'set' : 'not set' }}</strong> ·
            Second factor: <strong>{{ s.hasMfa ? 'on' : 'off' }}</strong> ·
            Sign-in methods: {{ s.providers.join(', ') || '—' }}
          </p>
        }

        @if (summary()?.hasPassword === false) {
          <h4>Set a first password</h4>
          <p class="endpoint-note">POST /v1/auth/accounts/{{ accountApi.userId() }}/credentials</p>
          <form (ngSubmit)="setUp()" class="section">
            <div class="form-group">
              <label>Password</label>
              <input type="password" [(ngModel)]="setup.password" name="setupPw" class="form-control" autocomplete="new-password" />
            </div>
            <div class="form-group">
              <label>PIN (optional, 4–8 digits)</label>
              <input type="password" [(ngModel)]="setup.pin" name="setupPin" class="form-control" inputmode="numeric" />
            </div>
            <app-password-violations [error]="setupError()" />
            <button type="submit" class="btn btn-secondary" [disabled]="busy()">Set password</button>
          </form>
        } @else {
          <h4>Change password</h4>
          <p class="endpoint-note">PUT /v1/auth/accounts/{{ accountApi.userId() }}/password</p>
          <form (ngSubmit)="changePassword()" class="section">
            <div class="form-group">
              <label>Current password</label>
              <input type="password" [(ngModel)]="pw.current" name="currentPw" class="form-control" autocomplete="current-password" />
            </div>
            <div class="form-group">
              <label>New password</label>
              <input type="password" [(ngModel)]="pw.next" name="newPw" class="form-control" autocomplete="new-password" />
            </div>
            <app-password-violations [error]="passwordError()" />
            <button type="submit" class="btn btn-secondary" [disabled]="busy()">Change password</button>
          </form>
        }

        <h4>{{ summary()?.hasPin ? 'Change PIN' : 'Set PIN' }}</h4>
        <p class="endpoint-note">PUT /v1/auth/accounts/{{ accountApi.userId() }}/pin &#123;currentPin?, newPin&#125;</p>
        <form (ngSubmit)="changePin()">
          @if (summary()?.hasPin) {
            <div class="form-group">
              <label>Current PIN</label>
              <input type="password" [(ngModel)]="pin.current" name="currentPin" class="form-control" inputmode="numeric" />
            </div>
          }
          <div class="form-group">
            <label>New PIN</label>
            <input type="password" [(ngModel)]="pin.next" name="newPin" class="form-control" placeholder="Numeric PIN" inputmode="numeric" />
          </div>
          <button type="submit" class="btn btn-secondary" [disabled]="busy()">Save PIN</button>
        </form>
      </div>
    </div>
  `,
  styles: [`
    h4 { margin: 1rem 0 0.25rem; }
    .section { margin-bottom: 1rem; }
  `]
})
export class CredentialsCardComponent implements OnInit {
  readonly accountApi = inject(AccountApi);
  private notify = inject(NotifyService);

  readonly busy = signal(false);
  readonly summary = signal<CredentialSummary | null>(null);
  readonly passwordError = signal<unknown>(null);
  readonly setupError = signal<unknown>(null);
  pw = { current: '', next: '' };
  pin = { current: '', next: '' };
  setup = { password: '', pin: '' };

  ngOnInit() {
    void this.load();
  }

  async load() {
    await this.run(async () => this.summary.set(await this.accountApi.credentials()), 'Could not load credentials');
  }

  async changePassword() {
    if (!this.pw.current || !this.pw.next) return;
    this.passwordError.set(null);
    await this.run(async () => {
      await this.accountApi.changePassword(this.pw.current, this.pw.next);
      this.notify.toast('Password changed!', 'success');
      this.pw = { current: '', next: '' };
    }, 'Password change failed', err => this.passwordError.set(err));
  }

  async setUp() {
    if (!this.setup.password) return;
    this.setupError.set(null);
    await this.run(async () => {
      await this.accountApi.setUpCredentials(this.setup.password, this.setup.pin || undefined);
      this.notify.toast('Password set!', 'success');
      this.setup = { password: '', pin: '' };
      this.summary.set(await this.accountApi.credentials());
    }, 'Could not set the password', err => this.setupError.set(err));
  }

  async changePin() {
    if (!this.pin.next) return;
    await this.run(async () => {
      await this.accountApi.changePin(this.pin.next, this.pin.current || undefined);
      this.notify.toast('PIN saved!', 'success');
      this.pin = { current: '', next: '' };
      this.summary.set(await this.accountApi.credentials());
    }, 'PIN change failed');
  }

  private async run(action: () => Promise<void>, failure: string, onError?: (err: unknown) => void) {
    this.busy.set(true);
    try {
      await action();
    } catch (err: any) {
      onError?.(err);
      this.notify.showApiError(err, failure);
    } finally {
      this.busy.set(false);
    }
  }
}
