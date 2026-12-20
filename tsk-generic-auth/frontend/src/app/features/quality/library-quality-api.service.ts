import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { QualityLoad } from './library-quality.types';
import { toQualityReport } from './quality-report';

/** Served next to the UI's own files, not by the gateway. Absent until a scan result is dropped in. */
export const LIBRARY_QUALITY_FILE = 'assets/quality/library-quality.json';

/** Loads the library's latest scan result at runtime, so a new scan needs no rebuild. */
@Injectable({ providedIn: 'root' })
export class LibraryQualityApi {
  private http = inject(HttpClient);

  async load(): Promise<QualityLoad> {
    try {
      const raw = await firstValueFrom(this.http.get<unknown>(LIBRARY_QUALITY_FILE));
      const report = toQualityReport(raw);
      return report ? { state: 'loaded', report } : { state: 'error', message: 'The file is not a quality report.' };
    } catch (err) {
      return this.failure(err);
    }
  }

  /** 404, or a host that answers index.html instead (not JSON), both mean no scan has been put there yet. */
  private failure(err: unknown): QualityLoad {
    if (err instanceof HttpErrorResponse && (err.status === 404 || err.status === 200)) return { state: 'missing' };
    const status = err instanceof HttpErrorResponse ? ` (HTTP ${err.status})` : '';
    return { state: 'error', message: `Could not load the scan result${status}.` };
  }
}
