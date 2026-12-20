import { formatProfileValue, profileValueType, toProfileRows } from './profile-rows';

describe('profile rows', () => {
  it('formats values for display', () => {
    expect(formatProfileValue(null)).toBe('—');
    expect(formatProfileValue(false)).toBe('false');
    expect(formatProfileValue(['A', 'B'])).toBe('A, B');
    expect(formatProfileValue({ a: 1 })).toBe('{"a":1}');
  });

  it('guesses a type', () => {
    expect(profileValueType('2026-01-02T00:00:00Z')).toBe('date');
    expect(profileValueType([])).toBe('array');
    expect(profileValueType(3)).toBe('number');
  });

  it('puts known fields first, then custom ones', () => {
    const rows = toProfileRows({ department: 'Ops', email: 'a@b.c', id: 'u1' });
    expect(rows.map(r => r.key)).toEqual(['id', 'email', 'department']);
  });
});
