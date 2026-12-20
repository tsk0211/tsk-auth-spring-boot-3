import { Component, inject, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CapabilityService } from '../../core/capability.service';
import { NAV_LINKS } from '../../shared/layout/nav-links';

/** Landing page: what the sample is, where each feature lives, and which optional modules are on. */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink],
  template: `
    <h1>TSK Generic Auth</h1>
    <p>A small app that uses the <code>tsk-auth</code> library for sign-up, sign-in, sessions, MFA, recovery, notifications and admin.</p>

    <h2>Pages</h2>
    <ul>
      <li><a routerLink="/auth/login">Sign in</a> or <a routerLink="/auth/signup">create an account</a></li>
      @for (link of pages; track link.path) {
        <li><a [routerLink]="link.path">{{ link.label }}</a></li>
      }
    </ul>

    <h2>Optional modules</h2>
    <table>
      <thead>
        <tr><th>Module</th><th>Status</th><th>Property</th></tr>
      </thead>
      <tbody>
        @for (item of capabilityList(); track item.key) {
          <tr>
            <td>{{ item.key }}</td>
            <td>{{ item.enabled ? 'On' : 'Off' }}</td>
            <td><code>{{ item.property }}</code></td>
          </tr>
        }
      </tbody>
    </table>
  `
})
export class HomeComponent {
  private readonly capability = inject(CapabilityService);

  readonly pages = NAV_LINKS.filter((link) => !link.exact);

  readonly capabilityList = computed(() =>
    Object.entries(this.capability.capabilities()).map(([key, val]) => ({
      key,
      enabled: val.enabled,
      property: val.property
    }))
  );
}
