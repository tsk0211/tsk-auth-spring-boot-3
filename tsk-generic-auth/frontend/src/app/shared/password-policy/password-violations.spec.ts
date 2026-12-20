import { describeViolation, readPasswordViolations } from './password-violations';

describe('password violations', () => {
  it('reads violations from an HttpErrorResponse-like object', () => {
    const err = {
      status: 400,
      error: {
        success: false,
        message: 'Password must be at least 12 characters',
        violations: [
          { code: 'PASSWORD_TOO_SHORT', message: 'Password must be at least 12 characters' },
          { code: 'PASSWORD_TOO_COMMON', message: 'This password is too common' }
        ]
      }
    };
    const list = readPasswordViolations(err);
    expect(list.length).toBe(2);
    expect(list[0].code).toBe('PASSWORD_TOO_SHORT');
  });

  it('reads violations from a plain body and ignores junk entries', () => {
    const list = readPasswordViolations({ violations: [null, 'x', { code: 'X', message: 'm' }] });
    expect(list).toEqual([{ code: 'X', message: 'm' }]);
  });

  it('returns an empty list when there are none', () => {
    expect(readPasswordViolations(null)).toEqual([]);
    expect(readPasswordViolations({ error: { message: 'other' } })).toEqual([]);
  });

  it('describes known codes with UI text and unknown ones with the server message', () => {
    expect(describeViolation({ code: 'PASSWORD_TOO_COMMON', message: 'x' })).toContain('common');
    expect(describeViolation({ code: 'CUSTOM_RULE', message: 'Server says no' })).toBe('Server says no');
  });
});
