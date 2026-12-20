import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { authPath, seg } from '../../core/api/auth-paths';
import { toQueryString } from '../../core/api/query-string';

export interface PolicyView {
  id: string;
  policyKey: string;
  version: number;
  status: string;
  permission: string;
  role?: string | null;
  conditionExpressions?: unknown;
}

export interface PolicyDraft {
  policyKey?: string;
  permission: string;
  role?: string;
  conditionExpression: string;
}

export interface SimulationRequest {
  principalType?: string;
  principalId: string;
  resourceType?: string;
  resourceId?: string;
}

/** Resource discovery and ABAC policies: `/authorization/resources` and `/authorization/policies`. */
@Injectable({ providedIn: 'root' })
export class AuthzApi {
  private api = inject(ApiService);

  /** The resources of one type the caller may pick from: `{items: [{id, label, resourceType}]}`. 400 for an unknown type. */
  async resources(type: string, search = ''): Promise<{ id: string; label: string; resourceType: string }[]> {
    const res = await this.api.get<any>(authPath('/authorization/resources') + toQueryString({ type, search }));
    return Array.isArray(res.body?.items) ? res.body.items : [];
  }

  /** Every version of one policy key. */
  async versions(policyKey: string): Promise<PolicyView[]> {
    const res = await this.api.get<any>(authPath('/authorization/policies') + toQueryString({ key: policyKey }));
    return Array.isArray(res.body?.items) ? res.body.items : [];
  }

  async createDraft(draft: PolicyDraft): Promise<PolicyView> {
    return (await this.api.post<PolicyView>(authPath('/authorization/policies'), draft)).body as PolicyView;
  }

  async validate(id: string): Promise<{ valid: boolean; error?: string }> {
    return (await this.api.post<any>(authPath(`/authorization/policies/${seg(id)}/validations`), {})).body;
  }

  async simulate(id: string, request: SimulationRequest): Promise<{ allowed: boolean; reasonCode: string }> {
    return (await this.api.post<any>(authPath(`/authorization/policies/${seg(id)}/simulations`), request)).body;
  }

  /** ACTIVE publishes the version, DISABLED turns it off; 422 when the move is not allowed. */
  async setStatus(id: string, status: 'ACTIVE' | 'DISABLED'): Promise<PolicyView> {
    return (await this.api.put<PolicyView>(authPath(`/authorization/policies/${seg(id)}/status`), { status })).body as PolicyView;
  }
}
