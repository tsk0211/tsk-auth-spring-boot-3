import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NotificationsApi } from './notifications-api.service';

/**
 * N7: the page an email's unsubscribe link can open (`/unsubscribe?token=`). It asks before sending, so a mail
 * scanner that follows links does not opt the person out. Mail clients use the one-click form POST (N8) instead.
 */
@Component({
  selector: 'app-unsubscribe',
  standalone: true,
  imports: [FormsModule],
  template: `
<div class="page-container">
  <div class="card narrow">
    <div class="card-header"><strong>N7 — Stop these emails</strong></div>
    <div class="card-body">
      <p class="endpoint-note">POST /v1/auth/notifications/optouts &#123;token&#125;</p>
      @if (done()) {
        <div class="alert alert-success">You will no longer get these emails.</div>
      } @else {
        <div class="form-group">
          <label>Unsubscribe token (from the email link)</label>
          <input type="text" [(ngModel)]="token" name="token" class="form-control" />
        </div>
        @if (error()) { <div class="alert alert-error">{{ error() }}</div> }
        <button class="btn btn-primary" (click)="optOut()" [disabled]="busy() || !token">Unsubscribe</button>
      }
    </div>
  </div>
</div>
  `,
  styles: [`.narrow { max-width: 480px; margin: 2rem auto; }`]
})
export class UnsubscribeComponent implements OnInit {
  private notificationsApi = inject(NotificationsApi);
  private route = inject(ActivatedRoute);

  readonly busy = signal(false);
  readonly done = signal(false);
  readonly error = signal('');
  token = '';

  ngOnInit() {
    this.token = this.route.snapshot.queryParamMap.get('token') ?? '';
  }

  async optOut() {
    this.error.set('');
    this.busy.set(true);
    try {
      await this.notificationsApi.optOut(this.token.trim());
      this.done.set(true);
    } catch (err: any) {
      this.error.set(err?.error?.error === 'invalid_token'
        ? 'This unsubscribe link is not valid.'
        : err?.error?.message || 'Could not unsubscribe.');
    } finally {
      this.busy.set(false);
    }
  }
}
