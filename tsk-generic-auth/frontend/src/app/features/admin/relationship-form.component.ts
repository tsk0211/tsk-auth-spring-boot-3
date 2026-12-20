import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { AdminUserView, AdminUsersApi } from './admin-users-api.service';

/** D4: grants a role to the chosen user, globally or on one resource; a DENY relationship restricts instead. */
@Component({
  selector: 'app-relationship-form',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (user(); as u) {
      <div class="card">
        <div class="card-header">
          <strong>D4 — Grant a role to {{ u.email }}</strong>
          <button class="btn btn-secondary btn-sm" (click)="closed.emit()">Close</button>
        </div>
        <div class="card-body">
          <p class="endpoint-note">POST /v1/auth/admin/users/{{ u.id }}/relationships — no self-grant, nothing beyond your access, no OWNER</p>
          <form (ngSubmit)="grant(u)">
            <div class="form-group">
              <label>Role</label>
              <input type="text" [(ngModel)]="form.role" name="relRole" class="form-control" placeholder="ADMIN" />
            </div>
            <div class="inline-row">
              <div class="form-group grow">
                <label>Resource type (optional)</label>
                <input type="text" [(ngModel)]="form.resourceType" name="relResType" class="form-control" placeholder="Blank for global" />
              </div>
              <div class="form-group grow">
                <label>Resource ID (optional)</label>
                <input type="text" [(ngModel)]="form.resourceId" name="relResId" class="form-control" />
              </div>
            </div>
            <div class="form-group deny">
              <input type="checkbox" [(ngModel)]="form.deny" name="relDeny" id="relDeny" />
              <label for="relDeny">Deny (restricts instead of granting)</label>
            </div>
            <button type="submit" class="btn btn-primary" [disabled]="busy() || !form.role">Grant</button>
          </form>
        </div>
      </div>
    }
  `,
  styles: [`
    .grow { flex: 1; min-width: 12rem; }
    .deny { display: flex; align-items: center; gap: 0.5rem; }
    .deny label { margin: 0; font-weight: 400; }
  `]
})
export class RelationshipFormComponent {
  private adminApi = inject(AdminUsersApi);
  private notify = inject(NotifyService);

  readonly user = input<AdminUserView | null>(null);
  readonly granted = output<void>();
  readonly closed = output<void>();
  readonly busy = signal(false);
  form = { role: '', resourceType: '', resourceId: '', deny: false };

  async grant(user: AdminUserView) {
    this.busy.set(true);
    try {
      await this.adminApi.grant(user.id, {
        role: this.form.role.trim(),
        resourceType: this.form.resourceType.trim() || undefined,
        resourceId: this.form.resourceId.trim() || undefined,
        deny: this.form.deny
      });
      this.notify.toast('Relationship granted!', 'success');
      this.form = { role: '', resourceType: '', resourceId: '', deny: false };
      this.granted.emit();
    } catch (err: any) {
      this.notify.showApiError(err, 'Grant failed');
    } finally {
      this.busy.set(false);
    }
  }
}
