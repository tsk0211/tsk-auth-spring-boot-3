import { LibraryQualityReport, ModuleQuality, NumericMeasure, QualityMeasures, QualityRatings } from './library-quality.types';

const NUMERIC: readonly NumericMeasure[] = [
  'coverage', 'lineCoverage', 'branchCoverage', 'tests', 'testFailures', 'skippedTests', 'linesOfCode',
  'bugs', 'vulnerabilities', 'codeSmells', 'securityHotspots', 'duplication'
];

type Json = Record<string, unknown>;

function asObject(value: unknown): Json | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : null;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function measures(raw: Json): QualityMeasures {
  const result: QualityMeasures = {};
  for (const key of NUMERIC) {
    const value = raw[key];
    if (typeof value === 'number' && Number.isFinite(value)) result[key] = value;
  }
  const ratings = asObject(raw['ratings']);
  if (ratings) {
    const r: QualityRatings = {
      reliability: text(ratings['reliability']),
      security: text(ratings['security']),
      maintainability: text(ratings['maintainability'])
    };
    result.ratings = r;
  }
  return result;
}

/**
 * Reads the parsed JSON into a report, keeping only fields of the right type, so a hand-edited or older file can never
 * put anything but numbers and short strings on the page. Returns null when it is not a report at all.
 */
export function toQualityReport(raw: unknown): LibraryQualityReport | null {
  const root = asObject(raw);
  if (!root) return null;
  const totals = asObject(root['totals']);
  const modules = Array.isArray(root['modules']) ? root['modules'] : null;
  if (!totals && !modules) return null;
  return {
    scannedAt: text(root['scannedAt']),
    commit: text(root['commit']),
    tool: text(root['tool']),
    qualityGate: text(root['qualityGate']),
    totals: totals ? measures(totals) : undefined,
    modules: (modules ?? [])
      .map(asObject)
      .filter((m): m is Json => m !== null)
      .map((m): ModuleQuality => ({ name: text(m['name']), ...measures(m) }))
  };
}
