import { Component, OnInit, inject, signal } from '@angular/core';
import { LIBRARY_QUALITY_FILE, LibraryQualityApi } from './library-quality-api.service';
import { QualityLoad } from './library-quality.types';
import { NONE, scanDate, shortCommit } from './quality-format';
import { QualityModulesTableComponent } from './quality-modules-table.component';
import { QualityTotalsComponent } from './quality-totals.component';

const COMMIT_BASE_URL = 'https://github.com/tsk0211/tsk-auth/commit/';

/**
 * Code quality of the tsk-auth library: the latest SonarQube scan with JaCoCo coverage, read at runtime from a JSON file
 * that the scan workflow produces. No numbers ship with the app; until a file is dropped in, the page says so.
 */
@Component({
  selector: 'app-quality',
  standalone: true,
  imports: [QualityTotalsComponent, QualityModulesTableComponent],
  template: `
<div class="page-container">
  <h2>Code quality</h2>
  <p class="intro">The tsk-auth library as a static analysis scan and its test coverage see it, module by module.</p>

  @switch (load()?.state) {
    @case (undefined) {
      <p class="muted">Loading the latest scan…</p>
    }
    @case ('loaded') {
      @if (report(); as r) {
        <div class="card">
          <div class="card-body scan">
            <span class="gate" [attr.data-gate]="r.qualityGate ?? 'NONE'">Quality gate: {{ r.qualityGate ?? none }}</span>
            <dl>
              <div><dt>Scanned</dt><dd>{{ date(r.scannedAt) }}</dd></div>
              <div><dt>Commit</dt><dd>
                @if (r.commit && isCommitId(r.commit)) {
                  <a [href]="commitUrl + r.commit" target="_blank" rel="noopener noreferrer"><code>{{ short(r.commit) }}</code></a>
                } @else { {{ short(r.commit) }} }
              </dd></div>
              <div><dt>Tool</dt><dd>{{ r.tool ?? none }}</dd></div>
            </dl>
          </div>
        </div>

        <h3>Whole library</h3>
        <app-quality-totals [totals]="r.totals ?? {}" />

        <h3>Per module</h3>
        <app-quality-modules-table [modules]="r.modules ?? []" />
      }
    }
    @case ('missing') {
      <div class="card empty">
        <div class="card-body">
          <h3>No scan loaded yet</h3>
          <p>This page shows real numbers only. To load them:</p>
          <ol>
            <li>Run the <strong>Library quality scan</strong> workflow in the repository's Actions tab.</li>
            <li>Download its <code>library-quality</code> artifact; the file is in its <code>quality/</code> folder.</li>
            <li>Put <code>library-quality.json</code> at <code>{{ file }}</code> next to the UI's files
              (<code>frontend/public/assets/quality/</code> before a build, or
              <code>/usr/share/nginx/html/assets/quality/</code> in the container).</li>
            <li>Reload this page. No rebuild is needed.</li>
          </ol>
        </div>
      </div>
    }
    @case ('error') {
      <div class="card empty">
        <div class="card-body">
          <h3>The scan could not be read</h3>
          <p>{{ errorMessage() }}</p>
          <button type="button" class="btn btn-secondary" (click)="reload()">Try again</button>
        </div>
      </div>
    }
  }
</div>
  `,
  styleUrl: './quality.component.css'
})
export class QualityComponent implements OnInit {
  private api = inject(LibraryQualityApi);

  protected readonly load = signal<QualityLoad | null>(null);
  protected readonly none = NONE;
  protected readonly file = LIBRARY_QUALITY_FILE;
  protected readonly commitUrl = COMMIT_BASE_URL;

  ngOnInit(): void {
    void this.reload();
  }

  async reload(): Promise<void> {
    this.load.set(null);
    this.load.set(await this.api.load());
  }

  protected report() {
    const current = this.load();
    return current?.state === 'loaded' ? current.report : null;
  }

  protected errorMessage(): string {
    const current = this.load();
    return current?.state === 'error' ? current.message : '';
  }

  protected date(iso: string | undefined): string {
    return scanDate(iso);
  }

  protected short(sha: string | undefined): string {
    return shortCommit(sha);
  }

  /** Only a hex commit id becomes a link. */
  protected isCommitId(sha: string): boolean {
    return /^[0-9a-f]{7,40}$/i.test(sha);
  }
}
