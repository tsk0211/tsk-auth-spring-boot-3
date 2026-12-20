import { Component, inject, signal } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { AccessAtView, AuditApi, AuditEntryView, AuditFilters } from './audit-api.service';

const PAGE_SIZE = 25;

/** AU1–AU4: search the audit trail, one person's trail, export it, and replay a person's access at a moment. */
@Component({
  selector: 'app-audit-card',
  standalone: true,
  imports: [DatePipe, FormsModule, JsonPipe],
  template: `
    <div class="card">
      <div class="card-header"><strong>AU1–AU3 — Audit trail</strong></div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/admin/audit · /users/&#123;userId&#125;?as= · /export?format=</p>
        <form class="filters" (ngSubmit)="search(0)">
          <input type="text" [(ngModel)]="f.type" name="aType" class="form-control" placeholder="Event type (or ACTION)" />
          <input type="text" [(ngModel)]="f.userId" name="aUser" class="form-control" placeholder="About user id" />
          <input type="text" [(ngModel)]="f.actor" name="aActor" class="form-control" placeholder="Actor id" />
          <select [(ngModel)]="f.outcome" name="aOutcome" class="form-control">
            <option value="">Any outcome</option><option>SUCCESS</option><option>DENIED</option><option>FAILED</option>
          </select>
          <input type="text" [(ngModel)]="f.from" name="aFrom" class="form-control" placeholder="From (ISO-8601)" />
          <input type="text" [(ngModel)]="f.to" name="aTo" class="form-control" placeholder="To (ISO-8601, exclusive)" />
          <div class="inline-row">
            <button type="submit" class="btn btn-primary" [disabled]="busy()">AU1 — Search</button>
            <button type="button" class="btn btn-secondary" (click)="searchUser(0)" [disabled]="busy() || !f.userId"
              title="Everything the user did or had done to them">AU2 — This user's trail</button>
            <button type="button" class="btn btn-secondary" (click)="exportTrail('csv')" [disabled]="busy()">AU3 — CSV</button>
            <button type="button" class="btn btn-secondary" (click)="exportTrail('ndjson')" [disabled]="busy()">AU3 — NDJSON</button>
          </div>
        </form>
        @if (exported()) {
          <div class="inline-row export"><span class="hint-text">{{ exported() }}</span><button type="button" class="btn btn-secondary btn-sm" (click)="download()">Download</button></div>
        }
        @if (items().length) {
          <table class="data-table">
            <thead><tr><th>When</th><th>Type / action</th><th>Outcome</th><th>Actor</th><th>About</th><th>From</th></tr></thead>
            <tbody>
              @for (e of items(); track e.id) {
                <tr (click)="open.set(open() === e.id ? '' : e.id)" class="row">
                  <td>{{ e.occurredAt | date: 'short' }}</td>
                  <td>{{ e.action || e.type }}</td>
                  <td>{{ e.outcome }}</td>
                  <td>{{ e.actorId || '—' }}</td>
                  <td>{{ e.subjectType ? e.subjectType + ':' + e.subjectId : (e.userId || '—') }}</td>
                  <td>{{ e.ipAddress || '' }}</td>
                </tr>
                @if (open() === e.id) { <tr><td colspan="6"><pre class="out">{{ e | json }}</pre></td></tr> }
              }
            </tbody>
          </table>
          <div class="inline-row pager">
            <button class="btn btn-secondary btn-sm" (click)="again(page() - 1)" [disabled]="busy() || page() === 0">← Newer</button>
            <span class="hint-text">Page {{ page() + 1 }} of {{ totalPages() || 1 }} ({{ total() }} entries)</span>
            <button class="btn btn-secondary btn-sm" (click)="again(page() + 1)" [disabled]="busy() || page() + 1 >= totalPages()">Older →</button>
          </div>
        } @else if (searched()) {
          <p class="hint-text">No entries.</p>
        }
      </div>
    </div>

    <div class="card">
      <div class="card-header"><strong>AU4 — Access at a moment</strong></div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/admin/audit/access?userId=&amp;at=</p>
        <form class="inline-row" (ngSubmit)="accessAt()">
          <input type="text" [(ngModel)]="accessUser" name="acUser" class="form-control" placeholder="User id" />
          <input type="text" [(ngModel)]="accessWhen" name="acAt" class="form-control" placeholder="At (ISO-8601)" />
          <button type="submit" class="btn btn-secondary" [disabled]="busy() || !accessUser || !accessWhen">Replay</button>
        </form>
        @if (access(); as a) { <pre class="out">{{ a | json }}</pre> }
      </div>
    </div>
  `,
  styles: [`
    .filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.5rem; margin-bottom: 0.75rem; }
    .filters .inline-row { grid-column: 1 / -1; }
    .inline-row .form-control { flex: 1; min-width: 10rem; }
    .row { cursor: pointer; }
    .out { font-size: 0.75rem; overflow: auto; max-height: 16rem; margin: 0.5rem 0 0; }
    .export, .pager { margin: 0.5rem 0; align-items: center; }
  `]
})
export class AuditCardComponent {
  private auditApi = inject(AuditApi);
  private notify = inject(NotifyService);

  readonly busy = signal(false);
  readonly searched = signal(false);
  readonly items = signal<AuditEntryView[]>([]);
  readonly page = signal(0);
  readonly total = signal(0);
  readonly totalPages = signal(0);
  readonly open = signal('');
  readonly exported = signal('');
  readonly access = signal<AccessAtView | null>(null);
  private exportFile: { text: string; name: string; type: string } | null = null;
  /** Which list the pager moves through. */
  private mode: 'search' | 'user' = 'search';
  f = { type: '', userId: '', actor: '', outcome: '', from: '', to: '' };
  accessUser = '';
  accessWhen = '';

  again(page: number) {
    return this.mode === 'user' ? this.searchUser(page) : this.search(page);
  }

  async search(page: number) {
    this.mode = 'search';
    await this.run(async () => this.show(await this.auditApi.search(this.filters(), Math.max(0, page), PAGE_SIZE)), 'Audit search failed');
  }

  async searchUser(page: number) {
    this.mode = 'user';
    const userId = this.f.userId.trim();
    await this.run(async () => this.show(
      await this.auditApi.forUser(userId, 'any', Math.max(0, page), PAGE_SIZE, this.f.from.trim() || undefined, this.f.to.trim() || undefined)
    ), 'Could not load the user trail');
  }

  async exportTrail(format: 'csv' | 'ndjson') {
    await this.run(async () => {
      const text = await this.auditApi.export(format, this.filters());
      const lines = text ? text.trimEnd().split('\n').length : 0;
      this.exportFile = { text, name: `audit.${format}`, type: format === 'csv' ? 'text/csv' : 'application/x-ndjson' };
      this.exported.set(`${format.toUpperCase()} export ready: ${lines} line(s).`);
    }, 'Export failed (needs system:audit-export)');
  }

  download() {
    if (!this.exportFile) return;
    const url = URL.createObjectURL(new Blob([this.exportFile.text], { type: this.exportFile.type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = this.exportFile.name;
    a.click();
    URL.revokeObjectURL(url);
  }

  async accessAt() {
    await this.run(async () => this.access.set(await this.auditApi.accessAt(this.accessUser.trim(), this.accessWhen.trim())), 'Access replay failed');
  }

  private filters(): AuditFilters {
    const out: AuditFilters = {};
    for (const [k, v] of Object.entries(this.f)) {
      if (v.trim()) (out as Record<string, string>)[k] = v.trim();
    }
    return out;
  }

  private show(result: { items: AuditEntryView[]; page: number; total: number; totalPages: number }) {
    this.items.set(result.items);
    this.page.set(result.page);
    this.total.set(result.total);
    this.totalPages.set(result.totalPages);
    this.searched.set(true);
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
