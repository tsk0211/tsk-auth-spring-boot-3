import { Component, inject, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { NotifyService } from '../../core/notify.service';
import { EmailTemplatesApi, TemplateContent, TemplateDetail, TemplateRow } from './email-template-api.service';

/** D8 and E1–E8: the OWNER's editor for what the application emails (auth-mailer). */
@Component({
  selector: 'app-email-template-card',
  standalone: true,
  imports: [FormsModule, JsonPipe],
  template: `
    <div class="card">
      <div class="card-header">
        <strong>D8, E1–E8 — Email templates</strong>
        <div class="inline-row">
          <button class="btn btn-secondary btn-sm" (click)="load()" [disabled]="busy()">{{ rows().length ? '↺ Reload' : 'Load' }}</button>
          <button class="btn btn-secondary btn-sm" (click)="loadSchema()" [disabled]="busy()">E1 — Schema</button>
        </div>
      </div>
      <div class="card-body">
        <p class="endpoint-note">/v1/auth/admin/email/templates — needs system:ownership (the OWNER)</p>
        @if (rows().length) {
          <table class="data-table">
            <thead><tr><th>Key</th><th>Description</th><th>Live</th><th>Draft</th><th></th></tr></thead>
            <tbody>
              @for (r of rows(); track r.key) {
                <tr [class.current]="key() === r.key">
                  <td><code>{{ r.key }}</code></td>
                  <td>{{ r.description }}</td>
                  <td>{{ r.publishedVersion ? 'v' + r.publishedVersion : (r.hasBuiltIn ? 'built-in' : '—') }}</td>
                  <td>{{ r.draftVersion ? 'v' + r.draftVersion : '—' }}</td>
                  <td><button class="btn btn-secondary btn-sm" (click)="open(r.key)" [disabled]="busy()">E2 — Open</button></td>
                </tr>
              }
            </tbody>
          </table>
        }
        @if (schema()) { <pre class="out">{{ schema() | json }}</pre> }

        @if (key()) {
          <h4>Editing <code>{{ key() }}</code></h4>
          <div class="form-group">
            <label>Subject</label>
            <input type="text" [(ngModel)]="draft.subject" name="tSubject" class="form-control" />
          </div>
          <div class="form-group">
            <label>HTML</label>
            <textarea [(ngModel)]="draft.html" name="tHtml" rows="6" class="form-control mono"></textarea>
          </div>
          <div class="form-group">
            <label>Text</label>
            <textarea [(ngModel)]="draft.text" name="tText" rows="4" class="form-control mono"></textarea>
          </div>
          @if (problems().length) {
            <div class="alert alert-error">@for (p of problems(); track p) { <div>{{ p }}</div> }</div>
          }
          <div class="inline-row">
            <button class="btn btn-primary btn-sm" (click)="saveDraft()" [disabled]="busy()">E3 — Save draft</button>
            <button class="btn btn-secondary btn-sm" (click)="preview()" [disabled]="busy()">E5 — Preview</button>
            <button class="btn btn-secondary btn-sm" (click)="sendTest()" [disabled]="busy()">E6 — Mail me a test</button>
            <button class="btn btn-primary btn-sm" (click)="publish()" [disabled]="busy()">E7 — Publish draft</button>
            <button class="btn btn-secondary btn-sm" (click)="deleteDraft()" [disabled]="busy()">E4 — Discard draft</button>
            <button class="btn btn-danger btn-sm" (click)="revert()" [disabled]="busy()">E8 — Back to built-in</button>
          </div>
          @if (detail()?.versions?.length) {
            <p class="hint-text">Versions:
              @for (v of detail()?.versions ?? []; track v.version) {
                <button class="link-btn" (click)="publish(v.version)" [disabled]="busy()" title="Roll back to this version">v{{ v.version }} ({{ v.status }})</button>
              }
            </p>
          }
          @if (rendered(); as r) {
            <h4>Preview: {{ r.subject }}</h4>
            <iframe class="frame" sandbox="" [srcdoc]="previewHtml()"></iframe>
            <pre class="out">{{ r.text }}</pre>
          }
        }
      </div>
    </div>
  `,
  styles: [`
    .current td { font-weight: 600; }
    h4 { margin: 1rem 0 0.5rem; }
    .mono { font-family: var(--font-mono); font-size: 0.8rem; }
    .out { font-size: 0.75rem; overflow: auto; max-height: 16rem; white-space: pre-wrap; }
    .frame { width: 100%; min-height: 16rem; border: 1px solid var(--border-color); border-radius: 6px; background: #fff; }
    .link-btn { border: none; background: none; color: var(--primary); cursor: pointer; text-decoration: underline; }
  `]
})
export class EmailTemplatesCardComponent {
  private templates = inject(EmailTemplatesApi);
  private notify = inject(NotifyService);
  private sanitizer = inject(DomSanitizer);

  readonly busy = signal(false);
  readonly rows = signal<TemplateRow[]>([]);
  readonly schema = signal<unknown>(null);
  readonly key = signal('');
  readonly detail = signal<TemplateDetail | null>(null);
  readonly rendered = signal<{ subject: string; html: string; text: string } | null>(null);
  readonly problems = signal<string[]>([]);
  /** The rendered HTML, shown in an iframe whose empty sandbox runs no scripts and reaches nothing. */
  readonly previewHtml = signal<SafeHtml | null>(null);
  draft: TemplateContent = { subject: '', html: '', text: '' };

  async load() {
    await this.run(async () => this.rows.set(await this.templates.list()), 'Could not load templates');
  }

  async loadSchema() {
    await this.run(async () => this.schema.set(this.schema() ? null : await this.templates.schema()), 'Could not load the schema');
  }

  async open(key: string) {
    await this.run(async () => {
      const d = await this.templates.get(key);
      this.key.set(key);
      this.detail.set(d);
      this.rendered.set(null);
      const source = d.draft ?? d.published ?? d.builtIn ?? {};
      this.draft = { subject: source.subject ?? '', html: source.html ?? '', text: source.text ?? '' };
    }, 'Could not open the template');
  }

  async saveDraft() {
    await this.step(() => this.templates.saveDraft(this.key(), this.draft), 'Draft saved.');
  }

  async deleteDraft() {
    await this.step(() => this.templates.deleteDraft(this.key()), 'Draft discarded.');
  }

  async preview() {
    await this.run(async () => {
      const r = await this.templates.preview(this.key(), this.draft);
      this.previewHtml.set(this.sanitizer.bypassSecurityTrustHtml(r.html ?? ''));
      this.rendered.set(r);
    }, 'Preview failed');
  }

  async sendTest() {
    await this.step(() => this.templates.test(this.key()), 'Test mailed to your address.', false);
  }

  async publish(version?: number) {
    const what = version ? `roll back to version ${version}` : 'publish the saved draft';
    if (!(await this.notify.confirm(`${what[0].toUpperCase()}${what.slice(1)}? Users get this wording from now on.`))) return;
    await this.step(() => this.templates.publish(this.key(), version), version ? 'Rolled back.' : 'Published.');
  }

  async revert() {
    if (!(await this.notify.confirm('Go back to the built-in wording? The live version stops being used.'))) return;
    await this.step(() => this.templates.revert(this.key()), 'Back to the built-in wording.');
  }

  /** A change, then the list and the open template again. */
  private async step(call: () => Promise<unknown>, done: string, reload = true) {
    await this.run(async () => {
      await call();
      this.notify.toast(done, 'success');
      if (reload) {
        this.rows.set(await this.templates.list());
        this.detail.set(await this.templates.get(this.key()));
      }
    }, 'The template change failed');
  }

  private async run(action: () => Promise<void>, failure: string) {
    this.problems.set([]);
    this.busy.set(true);
    try {
      await action();
    } catch (err: any) {
      const code = err?.error?.error;
      if (err?.status === 422 && Array.isArray(err?.error?.problems)) this.problems.set(err.error.problems);
      else if (code === 'wait_a_moment') this.notify.toast('warning', 'Wait a moment before sending another test.');
      else if (code === 'nothing_to_do') this.notify.toast('info', 'Nothing to do: there is no draft or published version.');
      else this.notify.showApiError(err, failure);
    } finally {
      this.busy.set(false);
    }
  }
}
