import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { AccountApi } from './account-api.service';
import { ProfileRow, toProfileRows } from './profile-rows';

/** C1 profile and C2 edit (username and phone; only the fields sent change). */
@Component({
  selector: 'app-profile-card',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header">
        <strong>C1 — Profile</strong>
        <button class="btn btn-secondary btn-sm" (click)="load()" [disabled]="loading()">↺ Reload</button>
      </div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/accounts/{{ accountApi.userId() }}</p>
        @if (loading()) {
          <p>Loading…</p>
        } @else if (rows().length) {
          <table class="data-table">
            <thead><tr><th>Field</th><th>Value</th><th>Type</th></tr></thead>
            <tbody>
              @for (r of rows(); track r.key) {
                <tr><td><strong>{{ r.key }}</strong></td><td>{{ r.display }}</td><td class="hint-text">{{ r.type }}</td></tr>
              }
            </tbody>
          </table>
          <p class="hint-text">Fields marked &#64;Sensitive in the library (password hash, PIN hash, etc.) are never returned — they are omitted, not masked.</p>
        } @else {
          <p class="hint-text">No profile data loaded yet.</p>
        }
      </div>
    </div>

    <div class="card">
      <div class="card-header"><strong>C2 — Edit profile (PATCH)</strong></div>
      <div class="card-body">
        <p class="endpoint-note">PATCH /v1/auth/accounts/{{ accountApi.userId() }}</p>
        <form (ngSubmit)="save()">
          <div class="form-group">
            <label>Username</label>
            <input type="text" [(ngModel)]="form.username" name="username" class="form-control" placeholder="Leave blank to keep" />
          </div>
          <div class="form-group">
            <label>Phone</label>
            <input type="tel" [(ngModel)]="form.phone" name="phone" class="form-control" placeholder="Leave blank to keep" />
          </div>
          @if (errors().length) {
            <div class="alert alert-error">@for (e of errors(); track e) { <div>{{ e }}</div> }</div>
          }
          <button type="submit" class="btn btn-primary" [disabled]="busy()">Save changes</button>
        </form>
      </div>
    </div>
  `
})
export class ProfileCardComponent implements OnInit {
  readonly accountApi = inject(AccountApi);
  private notify = inject(NotifyService);

  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly rows = signal<ProfileRow[]>([]);
  readonly errors = signal<string[]>([]);
  form = { username: '', phone: '' };

  ngOnInit() {
    void this.load();
  }

  async load() {
    this.loading.set(true);
    try {
      this.rows.set(toProfileRows(await this.accountApi.profile()));
    } catch (err: any) {
      this.notify.showApiError(err, 'Could not load profile');
    } finally {
      this.loading.set(false);
    }
  }

  async save() {
    this.errors.set([]);
    const patch: Record<string, unknown> = {};
    if (this.form.username.trim()) patch['username'] = this.form.username.trim();
    if (this.form.phone.trim()) patch['phone'] = this.form.phone.trim();
    if (!Object.keys(patch).length) {
      this.notify.toast('No changes', 'info');
      return;
    }
    this.busy.set(true);
    try {
      await this.accountApi.updateProfile(patch);
      this.notify.toast('Profile updated!', 'success');
      this.form = { username: '', phone: '' };
      await this.load();
    } catch (err: any) {
      const errs: string[] = [];
      if (err?.error?.errors) {
        for (const [k, v] of Object.entries(err.error.errors)) errs.push(`${k}: ${v}`);
      } else {
        errs.push(err?.error?.message || 'Update failed');
      }
      this.errors.set(errs);
    } finally {
      this.busy.set(false);
    }
  }
}
