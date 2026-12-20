import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { PasskeyCeremony } from '../../core/webauthn/passkey-ceremony';
import { FactorsApi } from './factors-api.service';
import { StepUpPrompt } from './step-up-prompt.service';

/** M5: registers a security key or passkey as a second factor. */
@Component({
  selector: 'app-webauthn-enroll',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header"><strong>M5 — WebAuthn / passkey</strong></div>
      <div class="card-body">
        @if (!supported) {
          <div class="gated-banner">
            <strong>WebAuthn not supported in this browser</strong><br/>
            WebAuthn requires a modern browser with HTTPS or localhost.
          </div>
        } @else {
          <p class="endpoint-note">
            POST /v1/auth/accounts/{{ factorsApi.userId() }}/factors &#123;type:"WEBAUTHN"&#125;<br/>
            Requires: tsk.auth.providers.mfa.webauthn.enabled=true, rp-id and origins configured for this origin.
          </p>
          <div class="form-group">
            <label>Credential name</label>
            <input type="text" [(ngModel)]="label" class="form-control" placeholder="My security key" />
          </div>
          <button class="btn btn-primary" (click)="enroll()" [disabled]="busy()">Register security key / passkey</button>
          @if (error()) {
            <div class="alert alert-error">{{ error() }}</div>
          }
        }
      </div>
    </div>
  `
})
export class WebAuthnEnrollComponent {
  readonly factorsApi = inject(FactorsApi);
  private notify = inject(NotifyService);
  private stepUp = inject(StepUpPrompt);
  private ceremony = inject(PasskeyCeremony);

  readonly enrolled = output<void>();
  readonly busy = signal(false);
  readonly error = signal('');
  readonly supported = this.ceremony.isSupported();
  label = 'My key';

  async enroll() {
    if (!this.factorsApi.userId()) return;
    const stepUpCode = await this.stepUp.forEnrollment();
    if (stepUpCode === null) return;
    this.error.set('');
    this.busy.set(true);
    try {
      // The setup is the browser's creation options; the new credential goes back as JSON text in `proof`.
      const { factor, setup } = await this.factorsApi.enroll({ type: 'WEBAUTHN', label: this.label }, stepUpCode);
      const credential = await this.ceremony.createCredential(setup);
      const data = await this.factorsApi.confirm(factor.id, JSON.stringify(credential));
      if (data?.backupCodes?.length) await this.notify.showCodes(data.backupCodes);
      this.notify.toast('Security key registered!', 'success');
      this.enrolled.emit();
    } catch (err: any) {
      this.error.set(err?.message ?? err?.error?.message ?? 'WebAuthn enrollment failed');
      this.notify.showApiError(err, 'WebAuthn enrollment failed');
    } finally {
      this.busy.set(false);
    }
  }
}
