import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { NotifyService } from '../../core/notify.service';
import { PasswordViolationsComponent } from '../../shared/password-policy/password-violations.component';
import { InvitationsApi } from './invitations-api.service';

/** I2: the page the invitation link opens (`/auth/accept-invitation?token=`). Needs the emailed code and a password. */
@Component({
  selector: 'app-accept-invitation',
  standalone: true,
  imports: [FormsModule, RouterModule, PasswordViolationsComponent],
  template: `
<div class="page-container">
  <div class="card narrow">
    <div class="card-header"><strong>I2 — Accept your invitation</strong></div>
    <div class="card-body">
      <p class="endpoint-note">POST /v1/auth/invitations/confirmations &#123;token, code, password&#125;</p>
      @if (done()) {
        <div class="alert alert-success">{{ done() }}</div>
        <a routerLink="/auth/login" class="btn btn-primary">Sign in</a>
      } @else {
        <form (ngSubmit)="accept()">
          <div class="form-group">
            <label>Invitation token (from the link)</label>
            <input type="text" [(ngModel)]="token" name="token" class="form-control" required />
          </div>
          <div class="form-group">
            <label>Code from your email</label>
            <input type="text" [(ngModel)]="code" name="code" class="form-control" maxlength="24" autocomplete="one-time-code" required />
          </div>
          <div class="form-group">
            <label>Choose a password</label>
            <input type="password" [(ngModel)]="password" name="password" class="form-control" autocomplete="new-password" required />
          </div>
          @if (error()) { <div class="alert alert-error">{{ error() }}</div> }
          <app-password-violations [error]="lastError()" />
          <button type="submit" class="btn btn-primary" [disabled]="busy()">Accept invitation</button>
        </form>
      }
    </div>
  </div>
</div>
  `,
  styles: [`.narrow { max-width: 480px; margin: 2rem auto; }`]
})
export class AcceptInvitationComponent implements OnInit {
  private invitations = inject(InvitationsApi);
  private notify = inject(NotifyService);
  private route = inject(ActivatedRoute);

  readonly busy = signal(false);
  readonly error = signal('');
  readonly done = signal('');
  readonly lastError = signal<unknown>(null);
  token = '';
  code = '';
  password = '';

  ngOnInit() {
    this.token = this.route.snapshot.queryParamMap.get('token') ?? '';
  }

  async accept() {
    if (!this.token || !this.code || !this.password) return;
    this.error.set('');
    this.lastError.set(null);
    this.busy.set(true);
    try {
      const res = await this.invitations.accept(this.token.trim(), this.code.trim(), this.password);
      this.done.set(res?.message || 'Your account is ready.');
      this.notify.toast('Invitation accepted!', 'success');
    } catch (err: any) {
      this.lastError.set(err);
      this.error.set(describeAcceptError(err));
    } finally {
      this.busy.set(false);
    }
  }
}

/** The library answers the same 400 for every bad token or code, so nothing can be probed. */
function describeAcceptError(err: any): string {
  const code = err?.error?.error;
  if (err?.status === 410 || code === 'invitation_expired') return 'This invitation expired. Ask for a new one.';
  if (code === 'weak_password') return err?.error?.message || 'Choose a stronger password.';
  if (code === 'invalid_invitation') return 'The link or the code is not right, or the invitation was already used.';
  return err?.error?.message || 'Could not accept the invitation.';
}
