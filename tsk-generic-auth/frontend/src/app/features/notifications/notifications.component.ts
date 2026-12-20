import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthStore } from '../../core/auth.store';
import { NotifyService } from '../../core/notify.service';
import { NotificationPreferencesComponent } from './notification-preferences.component';
import { NotificationQuery, NotificationView, NotificationsApi } from './notifications-api.service';

type Filter = 'all' | 'unread' | 'platform';

const PAGE_SIZE = 20;

/** N1–N3: the signed-in user's notifications, newest first, and platform announcements. */
@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [DatePipe, RouterModule, NotificationPreferencesComponent],
  template: `
<div class="page-container">
  <h2>Notifications</h2>
  @if (!store.isAuthenticated()) {
    <div class="card"><div class="card-body"><p>Please <a routerLink="/auth/login">sign in</a> first.</p></div></div>
  } @else {
    <div class="card">
      <div class="card-header">
        <strong>N1 — My notifications @if (unreadCount() !== null) { ({{ unreadCount() }} unread) }</strong>
        <div class="inline-row">
          @for (f of filters; track f) {
            <button class="btn btn-sm" [class.btn-primary]="filter() === f" [class.btn-secondary]="filter() !== f"
              (click)="setFilter(f)" [disabled]="busy()">{{ f }}</button>
          }
          <button class="btn btn-secondary btn-sm" (click)="markAll()" [disabled]="busy() || filter() === 'platform' || !unreadCount()">
            N3 — Mark all read
          </button>
        </div>
      </div>
      <div class="card-body">
        <p class="endpoint-note">GET /v1/auth/notifications?limit={{ pageSize }}&amp;offset={{ offset() }}{{ queryNote() }}</p>
        @if (items().length) {
          <table class="data-table">
            <thead><tr><th>When</th><th>Severity</th><th>Event</th><th>Message</th><th></th></tr></thead>
            <tbody>
              @for (n of items(); track n.id) {
                <tr [class.unread]="!n.read">
                  <td>{{ n.createdAt | date: 'short' }}</td>
                  <td>{{ n.severity || '—' }}</td>
                  <td><code>{{ n.eventType }}</code></td>
                  <td>{{ n.message }}</td>
                  <td>
                    @if (!n.read && filter() !== 'platform') {
                      <button class="btn btn-secondary btn-sm" (click)="markRead(n)" [disabled]="busy()">N2 — Read</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <p class="hint-text">{{ busy() ? 'Loading…' : 'Nothing here.' }}</p>
        }
        <div class="inline-row pager">
          <button class="btn btn-secondary btn-sm" (click)="page(-1)" [disabled]="busy() || offset() === 0">← Newer</button>
          <button class="btn btn-secondary btn-sm" (click)="page(1)" [disabled]="busy() || !hasMore()">Older →</button>
        </div>
      </div>
    </div>
    <app-notification-preferences />
  }
</div>
  `,
  styles: [`
    .unread td { font-weight: 600; }
    .pager { margin-top: 0.75rem; }
  `]
})
export class NotificationsComponent implements OnInit {
  readonly store = inject(AuthStore);
  private notificationsApi = inject(NotificationsApi);
  private notify = inject(NotifyService);

  readonly filters: Filter[] = ['all', 'unread', 'platform'];
  readonly pageSize = PAGE_SIZE;
  readonly filter = signal<Filter>('all');
  readonly offset = signal(0);
  readonly items = signal<NotificationView[]>([]);
  readonly unreadCount = signal<number | null>(null);
  readonly busy = signal(false);
  readonly hasMore = computed(() => this.items().length === PAGE_SIZE);
  readonly queryNote = computed(() => this.filter() === 'unread' ? '&read=false' : this.filter() === 'platform' ? '&scope=platform' : '');

  ngOnInit() {
    if (this.store.isAuthenticated()) void this.load();
  }

  setFilter(f: Filter) {
    this.filter.set(f);
    this.offset.set(0);
    void this.load();
  }

  page(direction: 1 | -1) {
    this.offset.set(Math.max(0, this.offset() + direction * PAGE_SIZE));
    void this.load();
  }

  async load() {
    const query: NotificationQuery = { limit: PAGE_SIZE, offset: this.offset() };
    if (this.filter() === 'unread') query.read = false;
    if (this.filter() === 'platform') query.scope = 'platform';
    this.busy.set(true);
    try {
      const page = await this.notificationsApi.list(query);
      this.items.set(page.notifications);
      if (page.unreadCount !== undefined) this.unreadCount.set(page.unreadCount);
    } catch (err: any) {
      this.notify.showApiError(err, 'Could not load notifications');
    } finally {
      this.busy.set(false);
    }
  }

  async markRead(n: NotificationView) {
    this.busy.set(true);
    try {
      await this.notificationsApi.markRead(n.id);
      this.items.update(list => list.map(i => (i.id === n.id ? { ...i, read: true } : i)));
      this.unreadCount.update(c => (c ? c - 1 : c));
    } catch (err: any) {
      this.notify.showApiError(err, 'Could not mark it read');
    } finally {
      this.busy.set(false);
    }
  }

  async markAll() {
    this.busy.set(true);
    try {
      const count = await this.notificationsApi.markAllRead();
      this.notify.toast(`${count} notification(s) marked read.`, 'success');
    } catch (err: any) {
      this.notify.showApiError(err, 'Could not mark all read');
    } finally {
      this.busy.set(false);
    }
    await this.load();
  }
}
