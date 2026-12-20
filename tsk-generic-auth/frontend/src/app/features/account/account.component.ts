import { Component, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { AccountApi } from './account-api.service';
import { ProfileCardComponent } from './profile-card.component';
import { CredentialsCardComponent } from './credentials-card.component';
import { EmailChangeCardComponent } from './email-change-card.component';
import { ActivityCardComponent } from './activity-card.component';
import { ApiKeysCardComponent } from './api-keys-card.component';
import { DeleteAccountCardComponent } from './delete-account-card.component';

/** Account center: one card per part of `/v1/auth/accounts/{id}`. Each card calls the library through a small service. */
@Component({
  selector: 'app-account',
  standalone: true,
  imports: [
    RouterModule, ProfileCardComponent, CredentialsCardComponent, EmailChangeCardComponent, ActivityCardComponent,
    ApiKeysCardComponent, DeleteAccountCardComponent
  ],
  template: `
<div class="page-container">
  <h2>Account center</h2>
  @if (!accountApi.userId()) {
    <div class="card"><div class="card-body"><p>Please <a routerLink="/auth/login">sign in</a> to view your account.</p></div></div>
  } @else {
    <app-profile-card />
    <app-credentials-card />
    <app-email-change-card />
    <app-activity-card />
    <app-api-keys-card />
    <app-delete-account-card />
  }
</div>
  `
})
export class AccountComponent {
  readonly accountApi = inject(AccountApi);
}
