import { isSentCodeFactor, isWebAuthnFactor, readLoginStep } from './login-step';

describe('readLoginStep', () => {
  it('reads an active login', () => {
    const step = readLoginStep({ status: 'active', accessToken: 't', sessionId: 's', userId: 'u', email: '', permissions: ['a'] });
    expect(step.kind).toBe('active');
    if (step.kind === 'active') {
      expect(step.accessToken).toBe('t');
      expect(step.email).toBeUndefined();
      expect(step.permissions).toEqual(['a']);
    }
  });

  it('reads an MFA step with its factors and challenge', () => {
    const step = readLoginStep({ status: 'mfa', id: 'L1', mfaType: 'WEBAUTHN', factors: [{ id: 'f', type: 'WEBAUTHN' }], factorId: 'f', challenge: { publicKey: {} } });
    expect(step.kind).toBe('mfa');
    if (step.kind === 'mfa') {
      expect(step.loginId).toBe('L1');
      expect(step.factors.length).toBe(1);
      expect(step.challenge).toEqual({ publicKey: {} });
    }
  });

  it('reads a pending start and falls back to the known login id', () => {
    const step = readLoginStep({ status: 'pending', next: 'PASSWORD' }, 'L2');
    expect(step).toEqual({ kind: 'pending', loginId: 'L2', next: 'PASSWORD', message: undefined, challenge: undefined });
  });

  it('rejects an active answer without a token and an unknown status', () => {
    expect(() => readLoginStep({ status: 'active' })).toThrow();
    expect(() => readLoginStep({ status: 'other' })).toThrow();
  });

  it('classifies factor types', () => {
    expect(isSentCodeFactor('SMS')).toBeTrue();
    expect(isSentCodeFactor('TOTP')).toBeFalse();
    expect(isWebAuthnFactor('WEBAUTHN')).toBeTrue();
  });
});
