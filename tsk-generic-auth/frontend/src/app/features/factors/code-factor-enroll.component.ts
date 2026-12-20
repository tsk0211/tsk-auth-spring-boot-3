import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { FactorsApi } from './factors-api.service';
import { StepUpPrompt } from './step-up-prompt.service';

/** What differs between the factors that are confirmed with a code sent to an address. */
interface CodeFactorKind {
  heading: string;
  type: 'SMS' | 'EMAIL';
  label: string;
  inputType: 'tel' | 'email';
  placeholder: string;
  note: string;
  sentNote: string;
  startLabel: string;
  codePrompt: string;
  done: string;
  startError: string;
  confirmError: string;
}

const KINDS: Record<'SMS' | 'EMAIL', CodeFactorKind> = {
  SMS: {
    heading: 'M3 — Enroll SMS', type: 'SMS', label: 'Phone number', inputType: 'tel',
    placeholder: '+14155551234', note: 'If no SMS provider is configured, the code appears in the server log.',
    sentNote: 'Code sent. Check the server log if SMS is not configured.', startLabel: 'Start SMS enrollment',
    codePrompt: 'Enter the SMS code (check server log if not configured):', done: 'SMS factor enrolled!',
    startError: 'SMS enrollment start failed', confirmError: 'SMS confirmation failed'
  },
  EMAIL: {
    heading: 'M4 — Enroll Email factor', type: 'EMAIL', label: 'Email address', inputType: 'email',
    placeholder: '', note: 'Requires a mail sender.', sentNote: 'Check your email. If mail is not configured, see the server log.',
    startLabel: 'Start email factor enrollment', codePrompt: 'Enter the code from your email:', done: 'Email factor enrolled!',
    startError: 'Email factor start failed', confirmError: 'Email factor confirmation failed'
  }
};

/** M3 and M4: a factor confirmed with a code sent by SMS or email. */
@Component({
  selector: 'app-code-factor-enroll',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header"><strong>{{ k().heading }}</strong></div>
      <div class="card-body">
        <p class="endpoint-note">POST /v1/auth/accounts/{{ factorsApi.userId() }}/factors &#123;type:"{{ k().type }}"&#125;</p>
        <p class="hint-text">{{ k().note }}</p>
        <div class="form-group">
          <label>{{ k().label }}</label>
          <input [type]="k().inputType" [(ngModel)]="destination" class="form-control" [placeholder]="k().placeholder" />
        </div>
        @if (pendingFactorId()) {
          <p class="hint-text">{{ k().sentNote }}</p>
          <div class="inline-row">
            <button class="btn btn-primary" (click)="confirm()" [disabled]="busy()">Enter confirmation code</button>
            <button class="btn btn-secondary" (click)="pendingFactorId.set(null)">Cancel</button>
          </div>
        } @else {
          <button class="btn btn-primary" (click)="start()" [disabled]="busy()">{{ k().startLabel }}</button>
        }
      </div>
    </div>
  `
})
export class CodeFactorEnrollComponent {
  readonly factorsApi = inject(FactorsApi);
  private notify = inject(NotifyService);
  private stepUp = inject(StepUpPrompt);

  readonly kind = input.required<'SMS' | 'EMAIL'>();
  readonly enrolled = output<void>();
  readonly k = computed(() => KINDS[this.kind()]);

  readonly busy = signal(false);
  readonly pendingFactorId = signal<string | null>(null);
  destination = '';

  async start() {
    if (!this.factorsApi.userId() || !this.destination) return;
    const kind = this.k();
    const stepUpCode = await this.stepUp.forEnrollment();
    if (stepUpCode === null) return;
    this.busy.set(true);
    try {
      const body = kind.type === 'SMS' ? { type: kind.type, phone: this.destination } : { type: kind.type, address: this.destination };
      const { factor } = await this.factorsApi.enroll(body, stepUpCode);
      this.pendingFactorId.set(factor.id);
    } catch (err: any) {
      this.notify.showApiError(err, kind.startError);
    } finally {
      this.busy.set(false);
    }
  }

  async confirm() {
    const factorId = this.pendingFactorId();
    if (!factorId) return;
    const kind = this.k();
    const code = await this.notify.codePrompt(kind.codePrompt);
    if (!code) return;
    this.busy.set(true);
    try {
      const data = await this.factorsApi.confirm(factorId, code);
      this.pendingFactorId.set(null);
      if (data?.backupCodes?.length) await this.notify.showCodes(data.backupCodes);
      this.notify.toast(kind.done, 'success');
      this.enrolled.emit();
    } catch (err: any) {
      this.notify.showApiError(err, kind.confirmError);
    } finally {
      this.busy.set(false);
    }
  }
}
