import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotifyService } from '../../core/notify.service';
import { InvitationCreated, InvitationsApi } from '../invitations/invitations-api.service';

/** I1: creates an account for a person and returns the invitation link once; the code is emailed to them. */
@Component({
  selector: 'app-invitations-card',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <div class="card-header"><strong>I1 — Invite a person</strong></div>
      <div class="card-body">
        <p class="endpoint-note">POST /v1/auth/admin/invitations &#123;email, name?&#125; — needs identity:user-create and auth-mailer</p>
        <form class="inline-row" (ngSubmit)="invite()">
          <input type="email" [(ngModel)]="email" name="invEmail" class="form-control" placeholder="person@example.com" />
          <input type="text" [(ngModel)]="name" name="invName" class="form-control" placeholder="Name (optional)" />
          <button type="submit" class="btn btn-primary" [disabled]="busy() || !email">Invite</button>
        </form>
        @if (created(); as c) {
          <div class="secret-box">
            <p>{{ c.message }}</p>
            <code>{{ c.invitationLink }}</code>
            <p class="hint-text">Expires {{ c.expiresAt }} · code {{ c.codeEmailed ? 'emailed' : 'NOT emailed (check the mail setup)' }} · user <code>{{ c.userId }}</code></p>
            <button class="btn btn-secondary btn-sm" (click)="copy(c.invitationLink)">Copy link</button>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .inline-row .form-control { flex: 1; min-width: 12rem; }
    .secret-box { margin-top: 0.75rem; }
    .secret-box code { display: block; word-break: break-all; margin: 0.5rem 0; }
  `]
})
export class InvitationsCardComponent {
  private invitations = inject(InvitationsApi);
  private notify = inject(NotifyService);

  readonly busy = signal(false);
  readonly created = signal<InvitationCreated | null>(null);
  email = '';
  name = '';

  async invite() {
    this.busy.set(true);
    try {
      this.created.set(await this.invitations.invite(this.email.trim(), this.name.trim() || undefined));
      this.email = '';
      this.name = '';
    } catch (err: any) {
      const code = err?.error?.error;
      if (code === 'email_unavailable') this.notify.toast('error', 'That email already has an account.');
      else if (code === 'invalid_email') this.notify.toast('error', 'That email address is not valid.');
      else this.notify.showApiError(err, 'Invitation failed');
    } finally {
      this.busy.set(false);
    }
  }

  async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.notify.toast('Copied.', 'success');
    } catch {
      this.notify.toast('warning', 'Copy failed; select the link and copy it by hand.');
    }
  }
}
