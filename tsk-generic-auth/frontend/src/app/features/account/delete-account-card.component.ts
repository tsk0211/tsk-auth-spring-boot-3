import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth.store';
import { NotifyService } from '../../core/notify.service';
import { AccountApi } from './account-api.service';

/** C5: deletes the account. Needs the password, or a step-up code when the account has none (social sign-in). */
@Component({
  selector: 'app-delete-account-card',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card danger-card">
      <div class="card-header"><strong>C5 — Delete account</strong></div>
      <div class="card-body">
        <p class="endpoint-note">DELETE /v1/auth/accounts/{{ accountApi.userId() }} &#123;password&#125; or X-Step-Up-Code</p>
        <div class="form-group">
          <label>Password (or leave empty to use a second-factor code)</label>
          <input type="password" [(ngModel)]="password" name="deletePw" class="form-control" autocomplete="current-password" />
        </div>
        <button class="btn btn-danger" (click)="deleteAccount()" [disabled]="busy()">Delete my account</button>
      </div>
    </div>
  `,
  styles: [`.danger-card { border-color: var(--danger); }`]
})
export class DeleteAccountCardComponent {
  readonly accountApi = inject(AccountApi);
  private notify = inject(NotifyService);
  private store = inject(AuthStore);

  readonly busy = signal(false);
  password = '';

  async deleteAccount() {
    const ok = await this.notify.confirm(
      'Delete your account? You will no longer be able to sign in. This cannot be undone from the UI.'
    );
    if (!ok) return;
    let stepUp: string | undefined;
    if (!this.password) {
      const code = await this.notify.codePrompt('Enter a current second-factor code or a backup code:');
      if (!code) return;
      stepUp = code;
    }
    this.busy.set(true);
    try {
      await this.accountApi.deleteAccount(this.password || undefined, stepUp);
      this.store.clearSession();
      this.notify.toast('Account deleted. You are now signed out.', 'info');
    } catch (err: any) {
      this.notify.showApiError(err, 'Delete failed');
    } finally {
      this.password = '';
      this.busy.set(false);
    }
  }
}
