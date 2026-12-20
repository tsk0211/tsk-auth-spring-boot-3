import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth.store';
import { NotifyService } from '../../core/notify.service';
import { AccountApi } from './account-api.service';

/** C4: change email in two steps — the warning first, then `confirm: true` with the current password. */
@Component({
  selector: 'app-email-change-card',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header"><strong>C4 — Change email</strong></div>
      <div class="card-body">
        <p class="endpoint-note">PUT /v1/auth/accounts/{{ accountApi.userId() }}/email &#123;newEmail, password?, confirm?&#125;</p>
        <form (ngSubmit)="submit()">
          <div class="form-group">
            <label>New email</label>
            <input type="email" [(ngModel)]="newEmail" name="newEmail" class="form-control" (ngModelChange)="warning.set('')" />
          </div>
          @if (warning()) {
            <div class="alert">{{ warning() }}</div>
            <div class="form-group">
              <label>Current password</label>
              <input type="password" [(ngModel)]="password" name="emailPw" class="form-control" autocomplete="current-password" />
            </div>
            <button type="submit" class="btn btn-danger" [disabled]="busy() || !password">Change email and sign out</button>
          } @else {
            <button type="submit" class="btn btn-secondary" [disabled]="busy() || !newEmail">Continue</button>
          }
        </form>
      </div>
    </div>
  `
})
export class EmailChangeCardComponent {
  readonly accountApi = inject(AccountApi);
  private notify = inject(NotifyService);
  private store = inject(AuthStore);

  readonly busy = signal(false);
  readonly warning = signal('');
  newEmail = '';
  password = '';

  async submit() {
    if (!this.newEmail) return;
    const confirming = !!this.warning();
    this.busy.set(true);
    try {
      const res = await this.accountApi.changeEmail(this.newEmail, this.password, confirming);
      if (!confirming) {
        this.warning.set(String(res['warning'] ?? 'Confirm the change with your current password.'));
        return;
      }
      this.notify.toast(String(res['message'] ?? 'Email changed.'), 'success');
      if (res['signedOut']) this.store.clearSession();
    } catch (err: any) {
      if (err?.status === 503) {
        this.notify.toast('503 — No mail sender configured. Set up auth-mailer to use this feature.', 'warning');
      } else {
        this.notify.showApiError(err, 'Email change failed');
      }
    } finally {
      this.busy.set(false);
    }
  }
}
