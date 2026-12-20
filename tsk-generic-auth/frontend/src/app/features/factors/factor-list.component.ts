import { Component, inject, output, signal } from '@angular/core';
import { NotifyService } from '../../core/notify.service';
import { FactorsApi, FactorView } from './factors-api.service';
import { StepUpPrompt } from './step-up-prompt.service';

/** M1 list and M6 removal (step-up for an active factor). */
@Component({
  selector: 'app-factor-list',
  standalone: true,
  template: `
    <div class="card">
      <div class="card-header">
        <strong>M1 — Factors</strong>
        <button class="btn btn-secondary btn-sm" (click)="reload.emit()" [disabled]="busy()">↺ Reload</button>
      </div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/accounts/{{ factorsApi.userId() }}/factors</p>
        @if (factorsApi.factors().length) {
          <table class="data-table">
            <thead><tr><th>Type</th><th>Label</th><th>Status</th><th>Last used</th><th>Action</th></tr></thead>
            <tbody>
              @for (f of factorsApi.factors(); track f.id) {
                <tr>
                  <td>{{ f.type }}</td>
                  <td>{{ f.label || '—' }}</td>
                  <td>{{ f.status }}</td>
                  <td>{{ f.lastUsedAt || '—' }}</td>
                  <td>
                    <button class="btn btn-danger btn-sm" (click)="removeFactor(f)" [disabled]="busy()">
                      {{ f.status === 'ACTIVE' ? 'Remove' : 'Cancel setup' }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <p class="hint-text">No factors enrolled yet.</p>
        }
      </div>
    </div>
  `
})
export class FactorListComponent {
  readonly factorsApi = inject(FactorsApi);
  private notify = inject(NotifyService);
  private stepUp = inject(StepUpPrompt);

  readonly reload = output<void>();
  readonly busy = signal(false);

  async removeFactor(factor: FactorView) {
    let code: string | undefined;
    if (factor.status === 'ACTIVE') {
      // M6: removing an active factor weakens the account, so the library asks for a step-up code.
      const answer = await this.stepUp.ask(`Remove ${factor.type} factor (${factor.label || factor.id})?`);
      if (!answer) return;
      code = answer;
    }
    this.busy.set(true);
    try {
      await this.factorsApi.remove(factor.id, code);
      this.notify.toast('Factor removed!', 'success');
      this.reload.emit();
    } catch (err: any) {
      this.notify.showApiError(err, 'Remove factor failed');
    } finally {
      this.busy.set(false);
    }
  }
}
