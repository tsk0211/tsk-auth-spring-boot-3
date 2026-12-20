import { Component, inject, output, signal } from '@angular/core';
import { PasskeyCeremony } from '../../../core/webauthn/passkey-ceremony';
import { LoginApi } from './login-api.service';
import { LoginStep } from './login-step';

/**
 * Passkey-only sign-in (A3): `POST /sessions/passkeys` returns a challenge with no account named, the browser lets
 * the person pick a passkey, and the assertion goes to `POST /sessions/{id}/factors` as `{type: "PASSKEY", value}`.
 */
@Component({
  selector: 'app-passkey-login',
  standalone: true,
  template: `
    @if (supported) {
      <button type="button" class="btn btn-secondary wide" (click)="signIn()" [disabled]="busy()">
        {{ busy() ? 'Waiting for your passkey…' : 'Sign in with a passkey' }}
      </button>
      @if (error()) { <div class="alert alert-error">{{ error() }}</div> }
    }
  `,
  styles: [`.wide { width: 100%; margin-bottom: 0.5rem; }`]
})
export class PasskeyLoginComponent {
  private loginApi = inject(LoginApi);
  private ceremony = inject(PasskeyCeremony);

  readonly advanced = output<LoginStep>();
  readonly busy = signal(false);
  readonly error = signal('');
  readonly supported = this.ceremony.isSupported();

  async signIn() {
    this.error.set('');
    this.busy.set(true);
    try {
      const started = await this.loginApi.startPasskey();
      if (started.kind !== 'pending' || !started.challenge) {
        this.advanced.emit(started);
        return;
      }
      const assertion = await this.ceremony.getAssertion(started.challenge);
      const next = await this.loginApi.submit(started.loginId, {
        type: started.next ?? 'PASSKEY',
        value: JSON.stringify(assertion)
      });
      this.advanced.emit(next);
    } catch (err: any) {
      if (err?.status === 404) {
        this.error.set('Passkey sign-in is off on this server (tsk.auth.providers.mfa.webauthn.passkey-login.enabled).');
      } else {
        this.error.set(err?.error?.message || err?.message || 'Passkey sign-in failed.');
      }
    } finally {
      this.busy.set(false);
    }
  }
}
