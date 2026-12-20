/**
 * `assets/quality/library-quality.json`, written by `.github/scripts/sonar_quality.py` after a SonarQube scan of the
 * library. Every field may be missing; the page shows "–" for those.
 */
export interface QualityRatings {
  /** A (best) to E. */
  reliability?: string;
  security?: string;
  maintainability?: string;
}

export interface QualityMeasures {
  /** Overall coverage, percent. */
  coverage?: number;
  lineCoverage?: number;
  branchCoverage?: number;
  tests?: number;
  testFailures?: number;
  skippedTests?: number;
  linesOfCode?: number;
  bugs?: number;
  vulnerabilities?: number;
  codeSmells?: number;
  securityHotspots?: number;
  /** Duplicated lines, percent. */
  duplication?: number;
  ratings?: QualityRatings;
}

/** One library module, for example auth-core. */
export interface ModuleQuality extends QualityMeasures {
  name?: string;
}

export interface LibraryQualityReport {
  /** ISO-8601 time of the scan. */
  scannedAt?: string;
  /** The commit that was scanned. */
  commit?: string;
  tool?: string;
  /** SonarQube's verdict: OK, WARN or ERROR. */
  qualityGate?: string;
  totals?: QualityMeasures;
  modules?: ModuleQuality[];
}

/** What loading the file ended in. */
export type QualityLoad =
  | { state: 'loaded'; report: LibraryQualityReport }
  | { state: 'missing' }
  | { state: 'error'; message: string };

/** The numeric measures, in the order the page shows them. */
export type NumericMeasure = Exclude<keyof QualityMeasures, 'ratings'>;
