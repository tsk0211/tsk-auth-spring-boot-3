import { ModuleQuality } from './library-quality.types';

export const NONE = '–';
const RATINGS = ['A', 'B', 'C', 'D', 'E'];

/** 81.94 → "81.9%"; missing → "–". */
export function percent(value: number | undefined): string {
  return value === undefined ? NONE : `${value.toFixed(1)}%`;
}

/** 30531 → "30,531"; missing → "–". */
export function count(value: number | undefined): string {
  return value === undefined ? NONE : Math.round(value).toLocaleString('en-US');
}

/** A to E, or "–" for anything else. */
export function grade(value: string | undefined): string {
  return value && RATINGS.includes(value) ? value : NONE;
}

/** The first 7 characters of a commit id. */
export function shortCommit(sha: string | undefined): string {
  return sha ? sha.slice(0, 7) : NONE;
}

/** An ISO time as a readable date, or "–". */
export function scanDate(iso: string | undefined): string {
  if (!iso) return NONE;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return NONE;
  return date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
}

export type ModuleSortKey = 'name' | 'coverage';
export type SortDirection = 'asc' | 'desc';

/** A sorted copy. Modules without the measure always come last, whatever the direction. */
export function sortModules(modules: readonly ModuleQuality[], key: ModuleSortKey, direction: SortDirection): ModuleQuality[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...modules].sort((a, b) => {
    if (key === 'name') return sign * (a.name ?? '').localeCompare(b.name ?? '');
    const x = a.coverage;
    const y = b.coverage;
    if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1;
    return sign * (x - y);
  });
}
