import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { AdminUsersApi } from './admin-users-api.service';

/** D1 metadata (assignable roles and known permissions) and D2 create role. */
@Component({
  selector: 'app-roles-card',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header">
        <strong>D1 — Roles &amp; permissions</strong>
        <button class="btn btn-secondary btn-sm" (click)="load()" [disabled]="busy()">↺ Reload</button>
      </div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/admin/metadata</p>
        <div class="columns">
          <div>
            <h4>Assignable roles</h4>
            <ul>@for (r of roles(); track r) { <li><code>{{ r }}</code></li> }</ul>
          </div>
          <div>
            <h4>Known permissions</h4>
            <ul>@for (p of permissions(); track p) { <li><code>{{ p }}</code></li> }</ul>
          </div>
        </div>
        <p class="hint-text">OWNER is never assignable and is left out of the list.</p>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><strong>D2 — Create role</strong></div>
      <div class="card-body">
        <p class="endpoint-note">POST /v1/auth/admin/roles — name ^[A-Z][A-Z0-9_]&#123;1,49&#125;$, OWNER reserved, only permissions you hold</p>
        <form (ngSubmit)="create()">
          <div class="form-group">
            <label>Role name</label>
            <input type="text" [(ngModel)]="name" name="roleName" class="form-control" placeholder="MY_ROLE" />
          </div>
          <div class="form-group">
            <label>Permissions (comma-separated)</label>
            <input type="text" [(ngModel)]="perms" name="perms" class="form-control" placeholder="resource:action,other:action" />
          </div>
          <button type="submit" class="btn btn-primary" [disabled]="busy() || !name">Create role</button>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 1rem; }
    .columns ul { margin: 0; padding-left: 1.25rem; max-height: 16rem; overflow: auto; }
    h4 { margin: 0 0 0.25rem; }
  `]
})
export class RolesCardComponent implements OnInit {
  private adminApi = inject(AdminUsersApi);
  private notify = inject(NotifyService);

  readonly busy = signal(false);
  readonly roles = signal<string[]>([]);
  readonly permissions = signal<string[]>([]);
  name = '';
  perms = '';

  ngOnInit() {
    void this.load();
  }

  async load() {
    this.busy.set(true);
    try {
      const meta = await this.adminApi.metadata();
      this.roles.set(meta.roles);
      this.permissions.set(meta.permissions);
    } catch (err: any) {
      this.notify.showApiError(err, 'Could not load metadata');
    } finally {
      this.busy.set(false);
    }
  }

  async create() {
    const permissions = this.perms.split(',').map(p => p.trim()).filter(Boolean);
    this.busy.set(true);
    try {
      await this.adminApi.createRole(this.name.trim(), permissions);
      this.notify.toast('Role created!', 'success');
      this.name = '';
      this.perms = '';
    } catch (err: any) {
      this.notify.showApiError(err, 'Create role failed');
    } finally {
      this.busy.set(false);
    }
    await this.load();
  }
}
