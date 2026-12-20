import { Component, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NotifyService } from '../../../core/notify.service';
import { AuthStore } from '../../../core/auth.store';
import { ExternalProviderView, ProvidersApi } from '../../../core/api/providers-api.service';
import { LoginApi } from './login-api.service';
import { ActiveLogin, LoginStep, MfaLogin, PendingLogin } from './login-step';
import { MfaStepComponent } from './mfa-step.component';
import { PasskeyLoginComponent } from './passkey-login.component';

type WizardStep = 'identifier' | 'credential' | 'mfa' | 'pending' | 'done';

/** The first-factor types this page offers; the server decides whether the account has one (it never says). */
const PRIMARY_METHODS = ['PASSWORD', 'PIN'];

/**
 * Sign-in wizard over the library's login API: `POST /sessions` names the account, `POST /sessions/{id}/factors`
 * answers each factor, `GET /sessions/{id}` polls a login that waits on a sent link. Passkey-only sign-in and the
 * second step live in child components.
 */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterModule, MfaStepComponent, PasskeyLoginComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit {
  private loginApi = inject(LoginApi);
  private providersApi = inject(ProvidersApi);
  private notify = inject(NotifyService);
  private store = inject(AuthStore);

  readonly methods = PRIMARY_METHODS;
  readonly step = signal<WizardStep>('identifier');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly socialProviders = signal<ExternalProviderView[]>([]);
  readonly loginId = signal('');
  readonly next = signal('PASSWORD');
  readonly mfa = signal<MfaLogin | null>(null);
  readonly pending = signal<PendingLogin | null>(null);

  form = { identifier: '', method: 'PASSWORD', credential: '', rememberMe: false };

  stepIndex = () => ['identifier', 'credential', 'mfa', 'done'].indexOf(this.step() === 'pending' ? 'mfa' : this.step()) + 1;
  totalSteps = () => 4;

  remainingLabel() {
    const s = this.store.remainingSeconds();
    if (!s) return '—';
    const m = Math.floor(s / 60);
    return m > 0 ? `${m}m ${s % 60}s` : `${s}s`;
  }

  async ngOnInit() {
    this.socialProviders.set((await this.providersApi.load()).providers);
  }

  back() {
    this.error.set('');
    this.form.credential = '';
    this.mfa.set(null);
    this.pending.set(null);
    this.store.setPendingLogin(null);
    this.step.set('identifier');
  }

  /** Step 1: `POST /sessions {identifier, method}` → `{id, status: "pending", next}`. */
  async submitIdentifier() {
    const identifier = this.form.identifier.trim();
    if (!identifier) return;
    await this.run(async () => {
      const started = await this.loginApi.start(identifier, this.form.method);
      if (started.kind !== 'pending') return this.advance(started);
      this.loginId.set(started.loginId);
      this.next.set(started.next ?? this.form.method);
      this.store.setPendingLogin({ status: 'pending', loginId: started.loginId, next: started.next });
      this.step.set('credential');
    }, 'Could not start the sign-in.');
  }

  /** Step 2: `POST /sessions/{id}/factors {type, value, rememberMe}`. */
  async submitCredential() {
    if (!this.form.credential) return;
    await this.run(async () => {
      const result = await this.loginApi.submit(this.loginId(), {
        type: this.next(),
        value: this.form.credential,
        rememberMe: this.form.rememberMe
      });
      this.form.credential = '';
      this.advance(result);
    }, 'Invalid credentials.');
  }

  /** Waiting on a link or code sent elsewhere: `GET /sessions/{id}` (410 once it expired). */
  async checkPending() {
    const p = this.pending();
    if (!p) return;
    await this.run(async () => {
      const result = await this.loginApi.status(p.loginId);
      if (result.kind === 'pending') this.notify.toast('info', 'Still waiting. Open the link or enter the code, then check again.');
      else this.advance(result);
    }, 'Could not read the sign-in.');
  }

  /** Moves the wizard to whatever the server answered. */
  advance(result: LoginStep) {
    this.error.set('');
    switch (result.kind) {
      case 'active':
        return this.complete(result);
      case 'mfa':
        this.mfa.set(result);
        this.store.setPendingLogin({
          status: 'mfa', loginId: result.loginId, factors: result.factors.map(f => f.type),
          factorId: result.factorId, challenge: result.challenge
        });
        this.step.set('mfa');
        return;
      case 'pending':
        this.pending.set(result);
        this.step.set('pending');
        return;
    }
  }

  private complete(result: ActiveLogin) {
    this.store.setSession({
      accessToken: result.accessToken,
      sessionId: result.sessionId,
      userId: result.userId,
      email: result.email ?? (this.form.identifier.includes('@') ? this.form.identifier : undefined),
      role: result.role,
      permissions: result.permissions
    });
    this.mfa.set(null);
    this.pending.set(null);
    this.step.set('done');
    this.notify.toast('Signed in successfully!', 'success');
  }

  private async run(action: () => Promise<void>, fallback: string) {
    this.error.set('');
    this.busy.set(true);
    try {
      await action();
    } catch (err: any) {
      if (err?.status === 410) {
        this.error.set('This sign-in expired. Start again.');
        this.step.set('identifier');
      } else {
        this.error.set(err?.error?.message || err?.message || fallback);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
