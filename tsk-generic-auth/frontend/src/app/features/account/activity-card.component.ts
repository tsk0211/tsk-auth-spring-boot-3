import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { NotifyService } from '../../core/notify.service';
import { AccountApi, ActivityItem } from './account-api.service';

const PAGE_SIZE = 20;

/** C6: the person's own recent activity (auth-audit). What admins did shows without naming them. */
@Component({
  selector: 'app-activity-card',
  standalone: true,
  imports: [DatePipe],
  template: `
    <div class="card">
      <div class="card-header">
        <strong>C6 — My activity</strong>
        <button class="btn btn-secondary btn-sm" (click)="load(0)" [disabled]="busy()">{{ loaded() ? '↺ Reload' : 'Load' }}</button>
      </div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/accounts/{{ accountApi.userId() }}/activity?page={{ page() }}&amp;size={{ pageSize }}</p>
        @if (unavailable()) {
          <div class="gated-banner">Activity needs the auth-audit module on the server.</div>
        } @else if (items().length) {
          <table class="data-table">
            <thead><tr><th>When</th><th>Action</th><th>Outcome</th><th>By</th><th>From</th></tr></thead>
            <tbody>
              @for (a of items(); track $index) {
                <tr>
                  <td>{{ a.at | date: 'short' }}</td>
                  <td>{{ a.action }}</td>
                  <td>{{ a.outcome }}</td>
                  <td>{{ a.doneBy }}</td>
                  <td>{{ a.ipAddress || '' }} {{ a.device || '' }}</td>
                </tr>
              }
            </tbody>
          </table>
          <div class="inline-row pager">
            <button class="btn btn-secondary btn-sm" (click)="load(page() - 1)" [disabled]="busy() || page() === 0">← Newer</button>
            <span class="hint-text">Page {{ page() + 1 }} of {{ totalPages() || 1 }}</span>
            <button class="btn btn-secondary btn-sm" (click)="load(page() + 1)" [disabled]="busy() || page() + 1 >= totalPages()">Older →</button>
          </div>
        } @else if (loaded()) {
          <p class="hint-text">No activity recorded yet.</p>
        }
      </div>
    </div>
  `,
  styles: [`.pager { margin-top: 0.75rem; align-items: center; }`]
})
export class ActivityCardComponent {
  readonly accountApi = inject(AccountApi);
  private notify = inject(NotifyService);

  readonly pageSize = PAGE_SIZE;
  readonly busy = signal(false);
  readonly loaded = signal(false);
  readonly unavailable = signal(false);
  readonly items = signal<ActivityItem[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);

  async load(page: number) {
    this.busy.set(true);
    try {
      const result = await this.accountApi.activity(Math.max(0, page), PAGE_SIZE);
      this.items.set(result.items);
      this.page.set(result.page);
      this.totalPages.set(result.totalPages);
      this.loaded.set(true);
    } catch (err: any) {
      if (err?.status === 404) this.unavailable.set(true);
      else this.notify.showApiError(err, 'Could not load activity');
    } finally {
      this.busy.set(false);
    }
  }
}
