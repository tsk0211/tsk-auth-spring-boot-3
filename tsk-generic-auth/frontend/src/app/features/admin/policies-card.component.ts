import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { AuthzApi, PolicyView } from './authz-api.service';

/** D6 resource discovery and D7 ABAC policies: draft, versions, validate, simulate, publish or disable. */
@Component({
  selector: 'app-policies-card',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header"><strong>D6 — Resources</strong></div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/authorization/resources?type=&amp;search=</p>
        <form class="inline-row" (ngSubmit)="findResources()">
          <input type="text" [(ngModel)]="resourceType" name="resType" class="form-control" placeholder="Resource type (required)" />
          <input type="text" [(ngModel)]="resourceSearch" name="resSearch" class="form-control" placeholder="Search" />
          <button type="submit" class="btn btn-secondary" [disabled]="busy() || !resourceType">Find</button>
        </form>
        @if (resources().length) {
          <ul class="list">@for (r of resources(); track r.id) { <li><code>{{ r.id }}</code> — {{ r.label }}</li> }</ul>
        }
      </div>
    </div>

    <div class="card">
      <div class="card-header"><strong>D7 — Policies (ABAC)</strong></div>
      <div class="card-body">
        <p class="endpoint-note">POST /v1/auth/authorization/policies → DRAFT · GET ?key= · …/&#123;id&#125;/validations · simulations · status</p>
        <form (ngSubmit)="createDraft()">
          <div class="inline-row">
            <input type="text" [(ngModel)]="draft.policyKey" name="pKey" class="form-control" placeholder="Policy key (optional)" />
            <input type="text" [(ngModel)]="draft.permission" name="pPerm" class="form-control" placeholder="Permission, e.g. agent:read" />
            <input type="text" [(ngModel)]="draft.role" name="pRole" class="form-control" placeholder="Role (optional)" />
          </div>
          <div class="form-group expr">
            <input type="text" [(ngModel)]="draft.conditionExpression" name="pExpr" class="form-control"
              placeholder="Condition expression (max 500 characters)" />
          </div>
          <button type="submit" class="btn btn-primary" [disabled]="busy() || !draft.permission || !draft.conditionExpression">Create draft</button>
        </form>
        <form class="inline-row versions" (ngSubmit)="loadVersions()">
          <input type="text" [(ngModel)]="key" name="vKey" class="form-control" placeholder="Policy key" />
          <button type="submit" class="btn btn-secondary" [disabled]="busy() || !key">Load versions</button>
        </form>
        @for (p of policies(); track p.id) {
          <div class="policy">
            <div class="row"><strong>{{ p.policyKey }} v{{ p.version }}</strong><span>{{ p.status }}</span></div>
            <div class="hint-text">{{ p.permission }}{{ p.role ? ' · role ' + p.role : '' }} · id <code>{{ p.id }}</code></div>
            <div class="inline-row">
              <button class="btn btn-secondary btn-sm" (click)="validate(p)" [disabled]="busy()">Validate</button>
              <button class="btn btn-secondary btn-sm" (click)="simulate(p)" [disabled]="busy()">Simulate</button>
              <button class="btn btn-primary btn-sm" (click)="setStatus(p, 'ACTIVE')" [disabled]="busy()">Publish</button>
              <button class="btn btn-danger btn-sm" (click)="setStatus(p, 'DISABLED')" [disabled]="busy()">Disable</button>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .inline-row .form-control { flex: 1; min-width: 10rem; }
    .expr { margin-top: 0.5rem; }
    .versions { margin-top: 1rem; }
    .list { margin: 0.75rem 0 0; padding-left: 1.25rem; }
    .policy { border: 1px solid var(--border-color); border-radius: 6px; padding: 0.75rem; margin-top: 0.5rem; }
    .policy .row { display: flex; justify-content: space-between; }
  `]
})
export class PoliciesCardComponent {
  private authz = inject(AuthzApi);
  private notify = inject(NotifyService);

  readonly busy = signal(false);
  readonly resources = signal<{ id: string; label: string; resourceType: string }[]>([]);
  readonly policies = signal<PolicyView[]>([]);
  resourceType = '';
  resourceSearch = '';
  key = '';
  draft = { policyKey: '', permission: '', role: '', conditionExpression: '' };

  async findResources() {
    await this.run(async () => this.resources.set(await this.authz.resources(this.resourceType.trim(), this.resourceSearch.trim())), 'Resource lookup failed');
  }

  async createDraft() {
    await this.run(async () => {
      const created = await this.authz.createDraft({
        policyKey: this.draft.policyKey.trim() || undefined,
        permission: this.draft.permission.trim(),
        role: this.draft.role.trim() || undefined,
        conditionExpression: this.draft.conditionExpression.trim()
      });
      this.notify.toast('Draft created.', 'success');
      this.key = created.policyKey;
      this.policies.set(await this.authz.versions(created.policyKey));
    }, 'Create draft failed');
  }

  async loadVersions() {
    await this.run(async () => this.policies.set(await this.authz.versions(this.key.trim())), 'Could not load policies');
  }

  async validate(p: PolicyView) {
    await this.run(async () => {
      const r = await this.authz.validate(p.id);
      this.notify.toast(r.valid ? 'success' : 'error', r.valid ? 'The conditions are valid.' : `Invalid: ${r.error ?? ''}`);
    }, 'Validation failed');
  }

  async simulate(p: PolicyView) {
    const principalId = await this.notify.prompt('Principal (user) id to simulate:');
    if (!principalId) return;
    const resource = await this.notify.prompt({ title: 'Resource as type:id (optional)', validator: () => null });
    const [resourceType, resourceId] = (resource ?? '').split(':');
    await this.run(async () => {
      const r = await this.authz.simulate(p.id, {
        principalId,
        resourceType: resourceType || undefined,
        resourceId: resourceId || undefined
      });
      this.notify.toast(r.allowed ? 'success' : 'warning', `${r.allowed ? 'Allowed' : 'Denied'} (${r.reasonCode})`);
    }, 'Simulation failed');
  }

  async setStatus(p: PolicyView, status: 'ACTIVE' | 'DISABLED') {
    await this.run(async () => {
      await this.authz.setStatus(p.id, status);
      this.notify.toast(status === 'ACTIVE' ? 'Published.' : 'Disabled.', 'success');
      this.policies.set(await this.authz.versions(p.policyKey));
    }, 'Status change failed');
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
