import { Component, inject, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { ClientCreated, ClientToken, OAuthClientsApi } from './oauth-clients-api.service';

/** O1 create and O2 deactivate client-credentials clients; O3 tries the token endpoint with a client's secret. */
@Component({
  selector: 'app-oauth-clients-card',
  standalone: true,
  imports: [FormsModule, JsonPipe],
  template: `
    <div class="card">
      <div class="card-header"><strong>O1–O2 — OAuth clients</strong></div>
      <div class="card-body">
        <p class="endpoint-note">POST /v1/auth/admin/clients &#123;name, scopes&#125; · DELETE /v1/auth/admin/clients/&#123;clientId&#125; — needs system:config</p>
        <form class="inline-row" (ngSubmit)="create()">
          <input type="text" [(ngModel)]="name" name="cName" class="form-control" placeholder="Client name" />
          <input type="text" [(ngModel)]="scopes" name="cScopes" class="form-control" placeholder="Scopes, comma separated" />
          <button type="submit" class="btn btn-primary" [disabled]="busy() || !name || !scopes">Create client</button>
        </form>
        @if (created(); as c) {
          <div class="secret-box">
            <p>{{ c.message || 'Copy the secret now; it is shown only once.' }}</p>
            <div>client_id: <code>{{ c.clientId }}</code></div>
            <div>client_secret: <code>{{ c.clientSecret }}</code></div>
            <div class="hint-text">scopes: {{ c.scopes.join(' ') }}</div>
          </div>
        }
        <form class="inline-row deactivate" (ngSubmit)="deactivate()">
          <input type="text" [(ngModel)]="deactivateId" name="dId" class="form-control" placeholder="Client id to deactivate" />
          <button type="submit" class="btn btn-danger" [disabled]="busy() || !deactivateId">Deactivate</button>
        </form>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><strong>O3 — Client-credentials token</strong></div>
      <div class="card-body">
        <p class="endpoint-note">POST /oauth/token (form-encoded) grant_type=client_credentials&amp;client_id&amp;client_secret&amp;scope</p>
        <form class="inline-row" (ngSubmit)="token()">
          <input type="text" [(ngModel)]="t.clientId" name="tId" class="form-control" placeholder="client_id" />
          <input type="password" [(ngModel)]="t.secret" name="tSecret" class="form-control" placeholder="client_secret" autocomplete="off" />
          <input type="text" [(ngModel)]="t.scope" name="tScope" class="form-control" placeholder="scope (space separated, optional)" />
          <button type="submit" class="btn btn-secondary" [disabled]="busy() || !t.clientId || !t.secret">Get token</button>
        </form>
        @if (issued(); as tok) { <pre class="out">{{ tok | json }}</pre> }
      </div>
    </div>
  `,
  styles: [`
    .inline-row .form-control { flex: 1; min-width: 10rem; }
    .secret-box { margin-top: 0.75rem; word-break: break-all; }
    .deactivate { margin-top: 1rem; }
    .out { margin-top: 0.75rem; font-size: 0.75rem; overflow: auto; word-break: break-all; white-space: pre-wrap; }
  `]
})
export class OAuthClientsCardComponent {
  private clients = inject(OAuthClientsApi);
  private notify = inject(NotifyService);

  readonly busy = signal(false);
  readonly created = signal<ClientCreated | null>(null);
  readonly issued = signal<ClientToken | null>(null);
  name = '';
  scopes = '';
  deactivateId = '';
  t = { clientId: '', secret: '', scope: '' };

  async create() {
    const scopes = this.scopes.split(',').map(s => s.trim()).filter(Boolean);
    await this.run(async () => {
      const c = await this.clients.create(this.name.trim(), scopes);
      this.created.set(c);
      this.t = { clientId: c.clientId, secret: c.clientSecret, scope: '' };
      this.name = '';
      this.scopes = '';
    }, 'Could not create the client');
  }

  async deactivate() {
    const ok = await this.notify.confirm(`Deactivate client ${this.deactivateId}? It can no longer get tokens.`);
    if (!ok) return;
    await this.run(async () => {
      await this.clients.deactivate(this.deactivateId.trim());
      this.notify.toast('Client deactivated.', 'success');
      this.deactivateId = '';
    }, 'Could not deactivate the client');
  }

  async token() {
    this.issued.set(null);
    await this.run(async () => {
      this.issued.set(await this.clients.token(this.t.clientId.trim(), this.t.secret, this.t.scope.trim() || undefined));
    }, 'Token request failed');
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
