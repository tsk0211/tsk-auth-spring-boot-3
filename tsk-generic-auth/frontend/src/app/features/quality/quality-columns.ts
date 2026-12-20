import { NumericMeasure } from './library-quality.types';

/** One measure as the page shows it. */
export interface MeasureColumn {
  key: NumericMeasure;
  label: string;
  /** Short header for the module table. */
  short: string;
  kind: 'percent' | 'count';
  /** True for counts where anything above zero deserves attention. */
  issue?: boolean;
}

/** Every numeric measure in display order; the totals tiles and the module table both use it. */
export const MEASURES: readonly MeasureColumn[] = [
  { key: 'coverage', label: 'Coverage', short: 'Cov.', kind: 'percent' },
  { key: 'lineCoverage', label: 'Line coverage', short: 'Lines', kind: 'percent' },
  { key: 'branchCoverage', label: 'Branch coverage', short: 'Branch', kind: 'percent' },
  { key: 'tests', label: 'Tests', short: 'Tests', kind: 'count' },
  { key: 'testFailures', label: 'Test failures', short: 'Fail', kind: 'count', issue: true },
  { key: 'skippedTests', label: 'Skipped tests', short: 'Skip', kind: 'count' },
  { key: 'linesOfCode', label: 'Lines of code', short: 'LoC', kind: 'count' },
  { key: 'bugs', label: 'Bugs', short: 'Bugs', kind: 'count', issue: true },
  { key: 'vulnerabilities', label: 'Vulnerabilities', short: 'Vuln.', kind: 'count', issue: true },
  { key: 'codeSmells', label: 'Code smells', short: 'Smells', kind: 'count', issue: true },
  { key: 'securityHotspots', label: 'Security hotspots', short: 'Hotspots', kind: 'count', issue: true },
  { key: 'duplication', label: 'Duplication', short: 'Dup.', kind: 'percent' }
];

/** The three SonarQube ratings, A (best) to E. */
export const RATINGS = [
  { key: 'reliability', label: 'Reliability', short: 'Rel.' },
  { key: 'security', label: 'Security', short: 'Sec.' },
  { key: 'maintainability', label: 'Maintainability', short: 'Maint.' }
] as const;
