import { Component, inject, signal } from '@angular/core';
import { NotifyService } from '../../core/notify.service';
import { FactorsApi } from './factors-api.service';
import { StepUpPrompt } from './step-up-prompt.service';

/** M7: unused backup codes, and regeneration behind a step-up code. */
@Component({
  selector: 'app-backup-codes',
  standalone: true,
  template: `
    <div class="card">
      <div class="card-header"><strong>M7 — Backup codes</strong></div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/accounts/{{ factorsApi.userId() }}/backupcodes</p>
        <div class="inline-row">
          <button class="btn btn-secondary" (click)="load()" [disabled]="busy()">View unused codes (step-up)</button>
          <button class="btn btn-danger" (click)="regenerate()" [disabled]="busy()">Regenerate codes (step-up)</button>
        </div>
        @if (codes().length) {
          <p class="codes-count">Remaining unused codes: {{ codes().length }}</p>
          <ul class="codes">
            @for (c of codes(); track c) { <li>{{ c }}</li> }
          </ul>
        }
      </div>
    </div>
  `,
  styles: [`
    .codes-count { font-size: 0.875rem; font-weight: 600; margin-top: 0.75rem; }
    .codes { font-family: monospace; font-size: 0.875rem; }
  `]
})
export class BackupCodesComponent {
  readonly factorsApi = inject(FactorsApi);
  private notify = inject(NotifyService);
  private stepUp = inject(StepUpPrompt);

  readonly busy = signal(false);
  readonly codes = signal<string[]>([]);

  async load() {
    if (!this.factorsApi.userId()) return;
    // Backup codes get past the second factor, so even reading them needs a step-up code.
    const code = await this.stepUp.ask('View your unused backup codes?');
    if (!code) return;
    this.busy.set(true);
    try {
      this.codes.set(await this.factorsApi.backupCodes(code));
    } catch (err: any) {
      this.notify.showApiError(err, 'Could not load backup codes');
    } finally {
      this.busy.set(false);
    }
  }

  async regenerate() {
    if (!this.factorsApi.userId()) return;
    const code = await this.stepUp.ask('Regenerate backup codes? The old ones stop working.');
    if (!code) return;
    this.busy.set(true);
    try {
      const codes = await this.factorsApi.regenerateBackupCodes(code);
      await this.notify.showCodes(codes);
      this.codes.set(codes);
    } catch (err: any) {
      this.notify.showApiError(err, 'Backup code regen failed');
    } finally {
      this.busy.set(false);
    }
  }
}
