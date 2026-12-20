import { Component, inject } from '@angular/core';
import { RUNTIME_CONFIG } from '../../core/config/runtime-config';
import { AuthStore } from '../../core/auth.store';
import { ThemeService } from '../../core/theme.service';
import { NotifyService } from '../../core/notify.service';

/** Local, per-browser preferences of the sample app. */
@Component({
  selector: 'app-settings',
  standalone: true,
  template: `
    <h1>Settings</h1>

    <section class="card">
      <h2>Display</h2>
      <button type="button" class="btn btn-secondary" (click)="theme.toggle()">
        {{ theme.isDark() ? 'Use light theme' : 'Use dark theme' }}
      </button>
    </section>

    <section class="card">
      <h2>Session</h2>
      <label class="checkbox">
        <input type="checkbox" [checked]="store.autoRefresh()" (change)="store.toggleAutoRefresh()" />
        Refresh the access token automatically when a request gets 401
      </label>
    </section>

    <section class="card">
      <h2>API</h2>
      <p>API base: <code>{{ apiBase || 'same origin' }}</code></p>
      <p class="muted">Read at start-up from <code>config.json</code>, written from <code>API_BASE_URL</code>. See DEPLOY.md.</p>
    </section>

    <section class="card">
      <h2>Reset</h2>
      <p class="muted">Signs this browser out and clears the theme choice.</p>
      <button type="button" class="btn btn-danger" (click)="resetState()">Reset local state</button>
    </section>
  `
})
export class SettingsComponent {
  readonly store = inject(AuthStore);
  readonly theme = inject(ThemeService);
  private readonly notify = inject(NotifyService);

  readonly apiBase = inject(RUNTIME_CONFIG).apiBaseUrl;

  async resetState(): Promise<void> {
    const ok = await this.notify.confirm('Clear the local session and theme choice?');
    if (!ok) return;
    this.store.clearSession();
    localStorage.removeItem('tsk-theme');
    this.notify.toast('Local state cleared', 'info');
  }
}
