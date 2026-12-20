import { Component, computed, inject, signal } from '@angular/core';
import { AuthStore } from '../../core/auth.store';
import { RolesCardComponent } from './roles-card.component';
import { UsersCardComponent } from './users-card.component';
import { SigningKeysCardComponent } from './signing-keys-card.component';
import { PoliciesCardComponent } from './policies-card.component';
import { AuditCardComponent } from './audit-card.component';
import { InvitationsCardComponent } from './invitations-card.component';
import { OAuthClientsCardComponent } from './oauth-clients-card.component';
import { EmailTemplatesCardComponent } from './email-template-card.component';

/** The admin console's sections; each is a card component with its own small API service. */
const SECTIONS = [
  { id: 'users', label: 'Users & roles' },
  { id: 'invitations', label: 'Invitations' },
  { id: 'policies', label: 'Policies' },
  { id: 'audit', label: 'Audit' },
  { id: 'keys', label: 'Signing keys' },
  { id: 'clients', label: 'OAuth clients' },
  { id: 'templates', label: 'Email templates' }
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [
    RolesCardComponent, UsersCardComponent, SigningKeysCardComponent, PoliciesCardComponent, AuditCardComponent,
    InvitationsCardComponent, OAuthClientsCardComponent, EmailTemplatesCardComponent
  ],
  template: `
<div class="page-container">
  <h2>Admin console</h2>

  @if (!isAdmin()) {
    <div class="gated-banner">
      <strong>Admin access required</strong><br/>
      This page is visible only for accounts with the OWNER or ADMIN role.<br/>
      Sign in with the bootstrap owner account to access it. Each call still needs its own permission on the server.
    </div>
  } @else {
    <nav class="tabs">
      @for (s of sections; track s.id) {
        <button class="tab" [class.active]="section() === s.id" (click)="section.set(s.id)">{{ s.label }}</button>
      }
    </nav>
    @switch (section()) {
      @case ('users') { <app-roles-card /> <app-users-card /> }
      @case ('invitations') { <app-invitations-card /> }
      @case ('policies') { <app-policies-card /> }
      @case ('audit') { <app-audit-card /> }
      @case ('keys') { <app-signing-keys-card /> }
      @case ('clients') { <app-oauth-clients-card /> }
      @case ('templates') { <app-email-template-card /> }
    }
  }
</div>
  `,
  styles: [`
    .tabs { display: flex; flex-wrap: wrap; gap: 0.25rem; border-bottom: 1px solid var(--border-color); margin-bottom: 1rem; }
    .tab { border: none; background: none; padding: 0.5rem 0.75rem; cursor: pointer; color: var(--text-muted); border-bottom: 2px solid transparent; }
    .tab.active { color: var(--text-primary, inherit); border-bottom-color: var(--primary); font-weight: 600; }
  `]
})
export class AdminComponent {
  private store = inject(AuthStore);

  readonly sections = SECTIONS;
  readonly section = signal<SectionId>('users');

  readonly isAdmin = computed(() => this.store.hasRole('OWNER') || this.store.hasRole('ADMIN'));
}
