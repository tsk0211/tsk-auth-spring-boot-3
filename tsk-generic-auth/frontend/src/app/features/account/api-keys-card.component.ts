import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { ApiKeyView, ApiKeysApi } from './api-keys-api.service';

/** K1–K3: the person's own API keys. The raw key is shown once, right after it is created. */
@Component({
  selector: 'app-api-keys-card',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header">
        <strong>K1–K3 — API keys</strong>
        <button class="btn btn-secondary btn-sm" (click)="load()" [disabled]="busy()">{{ loaded() ? '↺ Reload' : 'Load' }}</button>
      </div>
      <div class="card-body">
        <p class="endpoint-note">POST / GET /v1/auth/accounts/&#123;id&#125;/apikeys · DELETE …/apikeys/&#123;keyId&#125;</p>
        <form (ngSubmit)="create()" class="inline-row create">
          <input type="text" [(ngModel)]="name" name="keyName" class="form-control" placeholder="Name, e.g. CI deploys" />
          <input type="text" [(ngModel)]="scopes" name="keyScopes" class="form-control" placeholder="Scopes, comma separated (* = all)" />
          <input type="number" [(ngModel)]="validityDays" name="keyDays" class="form-control days" min="1" max="3650" placeholder="Days" />
          <button type="submit" class="btn btn-primary" [disabled]="busy() || !name || !scopes">Create key</button>
        </form>
        @if (newKey()) {
          <div class="secret-box">
            <p>Copy this key now. It is shown only once and cannot be recovered.</p>
            <code>{{ newKey() }}</code>
            <div class="inline-row">
              <button class="btn btn-secondary btn-sm" (click)="copy()">Copy</button>
              <button class="btn btn-secondary btn-sm" (click)="newKey.set('')">Done</button>
            </div>
          </div>
        }
        @if (keys().length) {
          <table class="data-table">
            <thead><tr><th>Name</th><th>Prefix</th><th>Scopes</th><th>Expires</th><th>Last used</th><th></th></tr></thead>
            <tbody>
              @for (k of keys(); track k.id) {
                <tr>
                  <td>{{ k.name }}</td>
                  <td><code>{{ k.displayPrefix }}</code></td>
                  <td>{{ k.scopes.join(', ') }}</td>
                  <td>{{ k.expiresAt || 'never' }}</td>
                  <td>{{ k.lastUsedAt || '—' }}</td>
                  <td>
                    @if (k.revoked) { <span class="hint-text">revoked</span> }
                    @else { <button class="btn btn-danger btn-sm" (click)="revoke(k)" [disabled]="busy()">Revoke</button> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        } @else if (loaded()) {
          <p class="hint-text">No API keys yet.</p>
        }
        <p class="hint-text">Send a key as the X-API-Key header or as "Authorization: Bearer tsk_ak_…". A request made with a key cannot create, list or revoke keys.</p>
      </div>
    </div>
  `,
  styles: [`
    .create { margin-bottom: 0.75rem; }
    .create .form-control { flex: 1; min-width: 10rem; }
    .create .days { flex: 0 0 6rem; min-width: 6rem; }
    .secret-box code { display: block; word-break: break-all; margin: 0.5rem 0; }
  `]
})
export class ApiKeysCardComponent {
  private apiKeys = inject(ApiKeysApi);
  private notify = inject(NotifyService);

  readonly busy = signal(false);
  readonly loaded = signal(false);
  readonly keys = signal<ApiKeyView[]>([]);
  readonly newKey = signal('');
  name = '';
  scopes = '*';
  validityDays: number | null = null;

  async load() {
    await this.run(async () => {
      this.keys.set(await this.apiKeys.list());
      this.loaded.set(true);
    }, 'Could not load API keys');
  }

  async create() {
    const scopes = this.scopes.split(',').map(s => s.trim()).filter(Boolean);
    if (!this.name.trim() || !scopes.length) return;
    await this.run(async () => {
      const created = await this.apiKeys.create(this.name.trim(), scopes, this.validityDays ?? undefined);
      this.newKey.set(created.key);
      this.name = '';
      this.keys.set(await this.apiKeys.list());
      this.loaded.set(true);
    }, 'Could not create the API key');
  }

  async revoke(key: ApiKeyView) {
    const ok = await this.notify.confirm(`Revoke the API key "${key.name}"? Anything using it stops working.`);
    if (!ok) return;
    await this.run(async () => {
      await this.apiKeys.revoke(key.id);
      this.notify.toast('API key revoked.', 'success');
      this.keys.set(await this.apiKeys.list());
    }, 'Could not revoke the API key');
  }

  async copy() {
    try {
      await navigator.clipboard.writeText(this.newKey());
      this.notify.toast('Copied.', 'success');
    } catch {
      this.notify.toast('Copy failed; select the key and copy it by hand.', 'warning');
    }
  }

  private async run(action: () => Promise<void>, failure: string) {
    this.busy.set(true);
    try {
      await action();
    } catch (err: any) {
      this.notify.showApiError(err, failure);
    } finally {
      this.busy.set(false);
    }
  }
}
