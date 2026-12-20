import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { AdminUserView, AdminUsersApi, RelationshipView } from './admin-users-api.service';
import { RelationshipFormComponent } from './relationship-form.component';

const PAGE_SIZE = 20;

/** D3 users (search, suspend, activate or unlock, delete) and D4 role relationships (grant, revoke). */
@Component({
  selector: 'app-users-card',
  standalone: true,
  imports: [DatePipe, FormsModule, RelationshipFormComponent],
  template: `
    <div class="card">
      <div class="card-header">
        <strong>D3 — Users ({{ total() }})</strong>
        <button class="btn btn-secondary btn-sm" (click)="load(page())" [disabled]="busy()">↺ Reload</button>
      </div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/admin/users?page={{ page() }}&amp;size={{ pageSize }}&amp;q=</p>
        <form class="inline-row search" (ngSubmit)="load(0)">
          <input type="text" [(ngModel)]="q" name="q" class="form-control" placeholder="Search email/username…" />
          <button type="submit" class="btn btn-secondary" [disabled]="busy()">Search</button>
        </form>
        @if (users().length) {
          <table class="data-table">
            <thead><tr><th>Email</th><th>Status</th><th>Roles</th><th>Last sign-in</th><th>Actions</th></tr></thead>
            <tbody>
              @for (u of users(); track u.id) {
                <tr>
                  <td>{{ u.email }}<div class="hint-text"><code>{{ u.id }}</code></div></td>
                  <td>{{ u.status }}</td>
                  <td>
                    @for (r of u.relationships; track r.id) {
                      <span class="rel">
                        {{ r.effect === 'DENY' ? '¬' : '' }}{{ r.role }}{{ r.resourceType && r.resourceType !== 'GLOBAL' ? ' @ ' + r.resourceType + ':' + r.resourceId : '' }}
                        <button class="link-btn" title="D4 — Revoke" (click)="revoke(u, r)" [disabled]="busy()">×</button>
                      </span>
                    }
                  </td>
                  <td>{{ u.lastLoginAt ? (u.lastLoginAt | date: 'short') : '—' }}</td>
                  <td class="actions">
                    @if (u.status === 'ACTIVE') {
                      <button class="btn btn-secondary btn-sm" (click)="setStatus(u, 'SUSPENDED')" [disabled]="busy()">Suspend</button>
                    }
                    <button class="btn btn-secondary btn-sm" (click)="setStatus(u, 'ACTIVE')" [disabled]="busy()"
                      title="ACTIVE also unlocks an account that failed sign-ins locked">Activate / unlock</button>
                    <button class="btn btn-secondary btn-sm" (click)="selected.set(u)" [disabled]="busy()">Grant role</button>
                    <button class="btn btn-danger btn-sm" (click)="remove(u)" [disabled]="busy()">Delete</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <div class="inline-row pager">
            <button class="btn btn-secondary btn-sm" (click)="load(page() - 1)" [disabled]="busy() || page() === 0">← Previous</button>
            <span class="hint-text">Page {{ page() + 1 }} of {{ totalPages() || 1 }}</span>
            <button class="btn btn-secondary btn-sm" (click)="load(page() + 1)" [disabled]="busy() || page() + 1 >= totalPages()">Next →</button>
          </div>
        } @else {
          <p class="hint-text">No users loaded.</p>
        }
      </div>
    </div>

    <app-relationship-form [user]="selected()" (granted)="load(page())" (closed)="selected.set(null)" />
  `,
  styles: [`
    .search { margin-bottom: 0.75rem; }
    .search .form-control { flex: 1; }
    .actions { display: flex; gap: 0.25rem; flex-wrap: wrap; }
    .rel { display: inline-flex; align-items: center; gap: 0.15rem; margin: 0 0.35rem 0.2rem 0; font-size: 0.8rem; }
    .link-btn { border: none; background: none; color: var(--danger); cursor: pointer; padding: 0 0.15rem; }
    .pager { margin-top: 0.75rem; align-items: center; }
  `]
})
export class UsersCardComponent implements OnInit {
  private adminApi = inject(AdminUsersApi);
  private notify = inject(NotifyService);

  readonly pageSize = PAGE_SIZE;
  readonly busy = signal(false);
  readonly users = signal<AdminUserView[]>([]);
  readonly page = signal(0);
  readonly total = signal(0);
  readonly totalPages = signal(0);
  readonly selected = signal<AdminUserView | null>(null);
  q = '';

  ngOnInit() {
    void this.load(0);
  }

  async load(page: number) {
    await this.run(async () => {
      const result = await this.adminApi.users(Math.max(0, page), PAGE_SIZE, this.q.trim() || undefined);
      this.users.set(result.items);
      this.page.set(result.page);
      this.total.set(result.total);
      this.totalPages.set(result.totalPages);
    }, 'Could not load users');
  }

  async setStatus(user: AdminUserView, status: 'ACTIVE' | 'SUSPENDED') {
    await this.run(async () => {
      await this.adminApi.setStatus(user.id, status);
      this.notify.toast(status === 'ACTIVE' ? 'User active (and unlocked).' : 'User suspended.', 'success');
      await this.load(this.page());
    }, 'Status change failed');
  }

  async remove(user: AdminUserView) {
    const ok = await this.notify.confirm(`Delete user ${user.email}?`);
    if (!ok) return;
    await this.run(async () => {
      await this.adminApi.deleteUser(user.id);
      this.notify.toast('User deleted', 'success');
      await this.load(this.page());
    }, 'Delete failed');
  }

  async revoke(user: AdminUserView, rel: RelationshipView) {
    const ok = await this.notify.confirm(`Revoke ${rel.role} from ${user.email}?`);
    if (!ok) return;
    await this.run(async () => {
      await this.adminApi.revoke(user.id, rel.id);
      this.notify.toast('Relationship revoked.', 'success');
      await this.load(this.page());
    }, 'Revoke failed');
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
