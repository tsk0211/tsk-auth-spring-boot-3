import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthStore } from '../../core/auth.store';
import { NotifyService } from '../../core/notify.service';
import { ApiService } from '../../core/api.service';
import { NAV_LINKS } from './nav-links';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="app-header">
      <a routerLink="/" class="brand">TSK Generic Auth</a>
      <nav class="nav-links" aria-label="Main navigation">
        @for (link of navLinks; track link.path) {
          <a [routerLink]="link.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!link.exact }">{{ link.label }}</a>
        }
      </nav>
      <div class="user">
        @if (authStore.isAuthenticated()) {
          <span>{{ authStore.user()?.email || authStore.user()?.userId }}</span>
          <button type="button" class="link-button" (click)="logout()">Sign out</button>
        } @else {
          <a routerLink="/auth/login">Sign in</a>
        }
      </div>
    </header>
  `,
  styleUrl: './header.component.css'
})
export class HeaderComponent {
  readonly navLinks = NAV_LINKS;
  authStore = inject(AuthStore);
  private api = inject(ApiService);
  private notify = inject(NotifyService);

  async logout(): Promise<void> {
    const confirmed = await this.notify.confirm({
      title: 'Sign out?',
      text: 'Do you want to log out of this device?',
      confirmText: 'Sign out',
      danger: true
    });

    if (confirmed) {
      const sessionId = this.authStore.sessionId();
      if (sessionId) {
        try {
          await this.api.delete(`/v1/auth/sessions/${sessionId}`);
        } catch {
          // Ignore
        }
      }
      this.authStore.clearSession();
      this.notify.toast('info', 'Logged out successfully');
    }
  }
}
