import { toQualityReport } from './quality-report';
import { count, grade, percent, scanDate, shortCommit, sortModules } from './quality-format';

describe('Library quality report', () => {
  it('keeps only fields of the right type', () => {
    const report = toQualityReport({
      scannedAt: '2026-12-14T15:00:00+00:00',
      commit: 'abcdef1234567',
      qualityGate: 'OK',
      totals: { coverage: 81.9, tests: '12', bugs: 0, ratings: { security: 'A', reliability: 7 } },
      modules: [{ name: 'auth-core', coverage: 90 }, 'junk', null]
    });
    expect(report).not.toBeNull();
    expect(report?.totals?.coverage).toBe(81.9);
    expect(report?.totals?.tests).toBeUndefined();
    expect(report?.totals?.bugs).toBe(0);
    expect(report?.totals?.ratings?.security).toBe('A');
    expect(report?.totals?.ratings?.reliability).toBeUndefined();
    expect(report?.modules?.length).toBe(1);
    expect(report?.tool).toBeUndefined();
  });

  it('is null for anything that is not a report', () => {
    expect(toQualityReport(null)).toBeNull();
    expect(toQualityReport('<!doctype html>')).toBeNull();
    expect(toQualityReport({ commit: 'abc' })).toBeNull();
  });

  it('shows a dash for missing values', () => {
    expect(percent(undefined)).toBe('–');
    expect(count(undefined)).toBe('–');
    expect(grade('Z')).toBe('–');
    expect(shortCommit(undefined)).toBe('–');
    expect(scanDate('not a date')).toBe('–');
  });

  it('formats present values', () => {
    expect(percent(81.94)).toBe('81.9%');
    expect(count(30531)).toBe('30,531');
    expect(grade('B')).toBe('B');
    expect(shortCommit('abcdef1234567')).toBe('abcdef1');
    expect(scanDate('2026-12-14T15:00:00+00:00')).toContain('UTC');
  });

  it('sorts by coverage with missing coverage last in both directions', () => {
    const modules = [{ name: 'b', coverage: 70 }, { name: 'none' }, { name: 'a', coverage: 90 }];
    expect(sortModules(modules, 'coverage', 'asc').map(m => m.name)).toEqual(['b', 'a', 'none']);
    expect(sortModules(modules, 'coverage', 'desc').map(m => m.name)).toEqual(['a', 'b', 'none']);
    expect(sortModules(modules, 'name', 'asc').map(m => m.name)).toEqual(['a', 'b', 'none']);
  });
});
