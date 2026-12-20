import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { FactorsApi } from './factors-api.service';
import { StepUpPrompt } from './step-up-prompt.service';

/** M2: TOTP enrollment with a QR code, then confirmation with a code from the authenticator app. */
@Component({
  selector: 'app-totp-enroll',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header"><strong>M2 — Enroll TOTP</strong></div>
      <div class="card-body">
        <p class="endpoint-note">POST /v1/auth/accounts/{{ factorsApi.userId() }}/factors &#123;type:"TOTP"&#125;</p>
        <div class="form-group">
          <label>Label</label>
          <input type="text" [(ngModel)]="totpLabel" class="form-control" placeholder="My authenticator" />
        </div>
        @if (pendingTotp(); as pending) {
          <p class="hint-text">Scan this QR code or enter the secret in your authenticator app:</p>
          <div class="qr-block">
            <canvas id="totp-qr"></canvas>
            <code class="secret">{{ pending.secret }}</code>
          </div>
          <div class="inline-row">
            <button class="btn btn-primary" (click)="confirmTotp()" [disabled]="busy()">Enter code to confirm</button>
            <button class="btn btn-secondary" (click)="pendingTotp.set(null)">Cancel</button>
          </div>
        } @else {
          <button class="btn btn-primary" (click)="startTotp()" [disabled]="busy()">Start TOTP enrollment</button>
        }
      </div>
    </div>
  `,
  styles: [`
    .qr-block { margin-bottom: 0.75rem; }
    .qr-block canvas { display: block; margin-bottom: 0.5rem; }
    .secret { word-break: break-all; font-size: 0.75rem; }
  `]
})
export class TotpEnrollComponent {
  readonly factorsApi = inject(FactorsApi);
  private notify = inject(NotifyService);
  private stepUp = inject(StepUpPrompt);

  readonly enrolled = output<void>();
  readonly busy = signal(false);
  readonly pendingTotp = signal<{ factorId: string; secret: string; otpauth: string } | null>(null);
  totpLabel = 'My authenticator';

  async startTotp() {
    if (!this.factorsApi.userId()) return;
    const stepUpCode = await this.stepUp.forEnrollment();
    if (stepUpCode === null) return;
    this.busy.set(true);
    try {
      const { factor, setup } = await this.factorsApi.enroll({ type: 'TOTP', label: this.totpLabel }, stepUpCode);
      const qrUri = String(setup?.['qrUri'] ?? '');
      this.pendingTotp.set({ factorId: factor.id, secret: String(setup?.['secret'] ?? ''), otpauth: qrUri });
      if (qrUri) {
        // The canvas appears on the next render.
        setTimeout(() => this.renderQr(qrUri), 50);
      }
    } catch (err: any) {
      this.notify.showApiError(err, 'TOTP start failed');
    } finally {
      this.busy.set(false);
    }
  }

  private async renderQr(uri: string) {
    try {
      const QRCode = await import('qrcode');
      const canvas = document.getElementById('totp-qr') as HTMLCanvasElement;
      if (canvas) await QRCode.toCanvas(canvas, uri, { width: 200 });
    } catch { /* qrcode not available */ }
  }

  async confirmTotp() {
    const pending = this.pendingTotp();
    if (!pending) return;
    const code = await this.notify.codePrompt('Enter the 6-digit TOTP code from your authenticator:');
    if (!code) return;
    this.busy.set(true);
    try {
      const data = await this.factorsApi.confirm(pending.factorId, code);
      this.pendingTotp.set(null);
      if (data?.backupCodes?.length) {
        // Shown once: the first active factor creates the account's backup codes.
        await this.notify.showCodes(data.backupCodes);
      }
      this.notify.toast('TOTP enrolled!', 'success');
      this.enrolled.emit();
    } catch (err: any) {
      this.notify.showApiError(err, 'TOTP confirmation failed');
    } finally {
      this.busy.set(false);
    }
  }
}
