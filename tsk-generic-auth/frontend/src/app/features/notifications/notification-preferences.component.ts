import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { NotificationPreferences, NotificationsApi } from './notifications-api.service';

/** N4–N6: which notifications are also emailed. Critical ones always are. */
@Component({
  selector: 'app-notification-preferences',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header"><strong>N4–N6 — Email preferences</strong></div>
      <div class="card-body">
        <p class="endpoint-note">GET / PUT / DELETE /v1/auth/notifications/preferences</p>
        @if (prefs(); as p) {
          <div class="form-group">
            <label>Email me notifications from this severity up</label>
            <div class="inline-row">
              <select [(ngModel)]="choice" name="severity" class="form-control narrow">
                @for (o of p.options; track o) { <option [value]="o">{{ o }}</option> }
              </select>
              <button class="btn btn-primary" (click)="save()" [disabled]="busy() || choice === p.emailMinSeverity">Save</button>
              <button class="btn btn-secondary" (click)="reset()" [disabled]="busy() || p.usingDefault">Use server default</button>
            </div>
          </div>
          <p class="hint-text">
            {{ p.usingDefault ? 'Using the server default' : 'Your own setting' }} (default: {{ p.defaultEmailMinSeverity }}).
            @if (p.notice) { {{ p.notice }} }
          </p>
        } @else if (unavailable()) {
          <div class="gated-banner">Preferences are not available on this server (no preference store or email policy).</div>
        } @else {
          <button class="btn btn-secondary" (click)="load()" [disabled]="busy()">Load preferences</button>
        }
      </div>
    </div>
  `,
  styles: [`.narrow { max-width: 12rem; }`]
})
export class NotificationPreferencesComponent implements OnInit {
  private notificationsApi = inject(NotificationsApi);
  private notify = inject(NotifyService);

  readonly prefs = signal<NotificationPreferences | null>(null);
  readonly unavailable = signal(false);
  readonly busy = signal(false);
  choice = '';

  ngOnInit() {
    void this.load();
  }

  async load() {
    await this.run(() => this.notificationsApi.preferences(), 'Could not load preferences');
  }

  async save() {
    await this.run(() => this.notificationsApi.setEmailMinSeverity(this.choice), 'Could not save preferences', 'Preferences saved.');
  }

  async reset() {
    await this.run(() => this.notificationsApi.resetPreferences(), 'Could not reset preferences', 'Back to the server default.');
  }

  private async run(call: () => Promise<NotificationPreferences>, failure: string, success?: string) {
    this.busy.set(true);
    try {
      const prefs = await call();
      this.prefs.set(prefs);
      this.choice = prefs?.emailMinSeverity ?? '';
      if (success) this.notify.toast(success, 'success');
    } catch (err: any) {
      if (err?.status === 503 || err?.status === 404) this.unavailable.set(true);
      else this.notify.showApiError(err, failure);
    } finally {
      this.busy.set(false);
    }
  }
}
