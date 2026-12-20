/** One of the account's active factors, as the MFA answer lists it. */
export interface LoginFactor {
  id: string;
  type: string;
  label?: string;
}

/** The access token and who signed in: `status: "active"` (201). */
export interface ActiveLogin {
  kind: 'active';
  accessToken: string;
  sessionId?: string;
  expiresInMs?: number;
  userId?: string;
  email?: string;
  role?: string;
  permissions?: string[];
}

/** A second factor is needed: `status: "mfa"` (200). A challenge for `factorId` was already issued. */
export interface MfaLogin {
  kind: 'mfa';
  loginId: string;
  mfaType: string;
  factors: LoginFactor[];
  factorId?: string;
  challenge?: Record<string, any>;
}

/** Waiting for something outside the browser (a link or code that was sent): `status: "pending"` (201/202/200). */
export interface PendingLogin {
  kind: 'pending';
  loginId: string;
  next?: string;
  message?: string;
  challenge?: Record<string, any>;
}

export type LoginStep = ActiveLogin | MfaLogin | PendingLogin;

/** Reads one answer of the `/sessions` login API into a step. Throws on a body it cannot read. */
export function readLoginStep(body: any, loginId?: string): LoginStep {
  const status = String(body?.status ?? '').toLowerCase();
  if (status === 'active' || (!status && body?.accessToken)) {
    if (!body?.accessToken) throw new Error('The sign-in finished without an access token.');
    return {
      kind: 'active',
      accessToken: body.accessToken,
      sessionId: body.sessionId || undefined,
      expiresInMs: body.expiresInMs,
      userId: body.userId || undefined,
      email: body.email || undefined,
      role: body.role || undefined,
      permissions: Array.isArray(body.permissions) ? body.permissions : undefined
    };
  }
  const id = String(body?.id ?? loginId ?? '');
  if (status === 'mfa') {
    return {
      kind: 'mfa',
      loginId: id,
      mfaType: String(body.mfaType ?? 'TOTP'),
      factors: Array.isArray(body.factors) ? body.factors : [],
      factorId: body.factorId || undefined,
      challenge: body.challenge || undefined
    };
  }
  if (status === 'pending') {
    return { kind: 'pending', loginId: id, next: body.next || undefined, message: body.message || undefined, challenge: body.challenge || undefined };
  }
  throw new Error('Unexpected sign-in answer.');
}

/** Factor types whose code is sent when challenged (so the page should say where to look). */
export function isSentCodeFactor(type: string | undefined): boolean {
  return type === 'SMS' || type === 'EMAIL';
}

/** The passkey second factor answers with a browser ceremony, not a typed code. */
export function isWebAuthnFactor(type: string | undefined): boolean {
  return type === 'WEBAUTHN';
}
