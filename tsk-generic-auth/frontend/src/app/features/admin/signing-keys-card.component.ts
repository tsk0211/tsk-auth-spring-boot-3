import { Component, inject, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { AdminUsersApi } from './admin-users-api.service';

type KeyType = 'ACCESS' | 'REFRESH' | 'COOKIE';

/** D5: rotates a signing key. The old key keeps validating (and stays in the JWKS) for one token lifetime. */
@Component({
  selector: 'app-signing-keys-card',
  standalone: true,
  imports: [FormsModule, JsonPipe],
  template: `
    <div class="card">
      <div class="card-header"><strong>D5 — Rotate a signing key</strong></div>
      <div class="card-body">
        <p class="endpoint-note">POST /v1/auth/admin/signingkeys &#123;type&#125; → 201 · GET /.well-known/jwks.json</p>
        <div class="inline-row">
          <select [(ngModel)]="type" name="keyType" class="form-control narrow">
            <option value="ACCESS">ACCESS — signs access tokens (RS256)</option>
            <option value="REFRESH">REFRESH — signs refresh tokens (RS256)</option>
            <option value="COOKIE">COOKIE — encrypts the refresh cookie (AES256)</option>
          </select>
          <button class="btn btn-danger" (click)="rotate()" [disabled]="busy()">Rotate</button>
          <button class="btn btn-secondary" (click)="loadJwks()" [disabled]="busy()">Show JWKS</button>
        </div>
        @if (result()) { <pre class="out">{{ result() | json }}</pre> }
        @if (jwks()) { <pre class="out">{{ jwks() | json }}</pre> }
      </div>
    </div>
  `,
  styles: [`
    .narrow { max-width: 26rem; }
    .out { margin-top: 0.75rem; font-size: 0.75rem; overflow: auto; max-height: 14rem; }
  `]
})
export class SigningKeysCardComponent {
  private adminApi = inject(AdminUsersApi);
  private notify = inject(NotifyService);

  readonly busy = signal(false);
  readonly result = signal<unknown>(null);
  readonly jwks = signal<unknown>(null);
  type: KeyType = 'ACCESS';

  async rotate() {
    const ok = await this.notify.confirm(`Rotate the ${this.type} key? New tokens use the new key; the old one keeps validating until they expire.`);
    if (!ok) return;
    this.busy.set(true);
    try {
      this.result.set(await this.adminApi.rotateKey(this.type));
      this.notify.toast('Key rotated!', 'success');
      if (this.type === 'ACCESS') this.jwks.set(await this.adminApi.jwks());
    } catch (err: any) {
      this.notify.showApiError(err, 'Key rotation failed');
    } finally {
      this.busy.set(false);
    }
  }

  async loadJwks() {
    this.busy.set(true);
    try {
      this.jwks.set(await this.adminApi.jwks());
    } catch (err: any) {
      this.notify.showApiError(err, 'Could not load the JWKS');
    } finally {
      this.busy.set(false);
    }
  }
}
