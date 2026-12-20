import { Component, computed, input } from '@angular/core';
import { describeViolation, readPasswordViolations } from './password-violations';

/** Shows the password-policy rules a rejected password broke, from the error of a sign-up, change, reset or invitation. */
@Component({
  selector: 'app-password-violations',
  standalone: true,
  template: `
    @if (items().length) {
      <div class="violations" role="alert">
        <strong>The password policy refused this password:</strong>
        <ul>
          @for (v of items(); track v.code + v.message) {
            <li><code>{{ v.code }}</code> {{ v.text }}</li>
          }
        </ul>
      </div>
    }
  `,
  styles: [`
    .violations {
      margin: 0.5rem 0 0.75rem;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--danger);
      border-radius: 6px;
      background: var(--danger-subtle);
      font-size: 0.8125rem;
    }
    .violations ul { margin: 0.25rem 0 0 1.1rem; padding: 0; }
    .violations code { font-size: 0.7rem; margin-right: 0.35rem; }
  `]
})
export class PasswordViolationsComponent {
  /** The HTTP error (or its body) the request failed with; null clears the list. */
  readonly error = input<unknown>(null);

  readonly items = computed(() =>
    readPasswordViolations(this.error()).map(v => ({ ...v, text: describeViolation(v) }))
  );
}
