import { Component, inject, signal, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { NotifyService } from '../../core/notify.service';
import { FactorsApi } from './factors-api.service';
import { FactorListComponent } from './factor-list.component';
import { TotpEnrollComponent } from './totp-enroll.component';
import { CodeFactorEnrollComponent } from './code-factor-enroll.component';
import { WebAuthnEnrollComponent } from './webauthn-enroll.component';
import { BackupCodesComponent } from './backup-codes.component';

/** Second factors page: the list plus one card per factor kind. Each card owns its own enrollment flow. */
@Component({
  selector: 'app-factors',
  standalone: true,
  imports: [RouterModule, FactorListComponent, TotpEnrollComponent, CodeFactorEnrollComponent, WebAuthnEnrollComponent, BackupCodesComponent],
  template: `
<div class="page-container">
  <h2>Second factors</h2>

  @if (!factorsApi.userId()) {
    <div class="card"><div class="card-body"><p>Please <a routerLink="/auth/login">sign in</a> first.</p></div></div>
  } @else {
    <app-factor-list (reload)="loadFactors()" />
    <app-totp-enroll (enrolled)="loadFactors()" />
    <app-code-factor-enroll kind="SMS" (enrolled)="loadFactors()" />
    <app-code-factor-enroll kind="EMAIL" (enrolled)="loadFactors()" />
    <app-webauthn-enroll (enrolled)="loadFactors()" />
    <app-backup-codes />
  }
</div>
  `
})
export class FactorsComponent implements OnInit {
  readonly factorsApi = inject(FactorsApi);
  private notify = inject(NotifyService);

  readonly loading = signal(false);

  async ngOnInit() {
    if (this.factorsApi.userId()) await this.loadFactors();
  }

  async loadFactors() {
    if (!this.factorsApi.userId()) return;
    this.loading.set(true);
    try {
      await this.factorsApi.refresh();
    } catch (err: any) {
      this.notify.showApiError(err, 'Could not load factors');
    } finally {
      this.loading.set(false);
    }
  }
}
